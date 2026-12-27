import PDFDocument from "pdfkit";
import fs from "fs";
import { purchaseOrderPdfFilename } from "@/lib/export-filename.mts";
import {
  letterContentWidth,
  loadPdfEmbedImage,
  resolveStoredImagePath,
  formatQuoteDate,
  formatTermsDisplayLines,
} from "../../quotations/quotation-letter-common.mts";
import { resolveBrandingAbsolutePath } from "../../quotations/branding-upload.mts";
import { registerQuotationPdfFonts } from "../../quotations/pdf/utils/pdfFonts.mts";
import {
  drawLetterhead,
  type LetterheadAssets,
} from "../../quotations/pdf/components/letterhead.mts";
import {
  drawFooter,
  FOOTER_IMAGE_GAP,
  measureFooterImageHeight,
} from "../../quotations/pdf/components/footer.mts";
import { setFooterImageReserve } from "../../quotations/pdf/utils/pageInsets.mts";
import {
  buildLetterheadFallbackLines,
} from "../../quotations/export-dataBuilders.mts";
import {
  measureSellerMetaHeight,
  paintSellerMetaBlock,
} from "../../quotations/pdf/components/invoiceSellerMeta.mts";
import {
  measureAddressCardsHeight,
  paintAddressCards,
} from "../../quotations/pdf/components/addressCards.mts";
import {
  drawInvoiceTable,
  measureInvoiceTableHeight,
  paintAmountInWords,
  measureAmountInWordsHeight,
} from "../../quotations/pdf/components/invoiceTable.mts";
import {
  measureCompactTermsHeight,
  paintCompactTerms,
} from "../../quotations/pdf/components/compactTerms.mts";
import {
  measureQuoteFooterHeight,
  paintQuoteFooter,
} from "../../quotations/pdf/components/quoteFooter.mts";
import { createLayoutState, renderBlock } from "../../quotations/pdf/utils/sectionRenderer.mts";
import { contentLeft } from "../../quotations/pdf/utils/pagination.mts";
import {
  COLORS,
  FONTS,
  FONT_SIZES,
  SPACING,
} from "../../quotations/pdf/constants/index.mts";
import type { PDFDoc, AddressCardData } from "../../quotations/pdf/types.mts";
import type { PurchaseOrderExportContext } from "./types.mts";

export { purchaseOrderPdfFilename };

function trimOrNull(value: string | null | undefined): string | null {
  const t = value?.trim();
  return t ? t : null;
}

function resolveUploadPath(relative: string | null | undefined): string | null {
  const abs = resolveBrandingAbsolutePath(relative);
  if (!abs || !fs.existsSync(abs)) return null;
  return abs;
}

/** The PO recipient block intentionally contains only vendor name and location. */
function buildToVendorLines(
  vendor: PurchaseOrderExportContext["po"]["vendor"],
): string[] {
  const lines: string[] = [trimOrNull(vendor.name) ?? "—"];

  const gstNumber = trimOrNull(vendor.gstNumber)
    ?.replace(/\s/g, "")
    .toUpperCase();
  if (gstNumber) lines.push(`GSTIN: ${gstNumber}`);

  const cityState = [vendor.city, vendor.state]
    .map((p) => trimOrNull(p))
    .filter(Boolean)
    .join(", ");
  const pincode = trimOrNull(vendor.pincode);
  if (cityState || pincode) {
    lines.push(
      [cityState, pincode ? `PIN code: ${pincode}` : null]
        .filter(Boolean)
        .join(" · "),
    );
  }

  return lines;
}

function buildBillingAddressLines(
  po: PurchaseOrderExportContext["po"],
): string[] {
  const lines: string[] = [trimOrNull(po.billingCompanyName) || "—"];

  const street = trimOrNull(po.billingAddress);
  if (street) lines.push(street);

  const locality = [po.billingCity, po.billingState, po.billingPincode]
    .map((p) => trimOrNull(p))
    .filter(Boolean)
    .join(", ");
  if (locality) lines.push(locality);

  return lines;
}

function buildCompanyDeliveryAddressLines(
  po: PurchaseOrderExportContext["po"],
): string[] {
  const lines: string[] = [
    trimOrNull(po.shippingCompanyName) ||
      trimOrNull(po.billingCompanyName) ||
      "Racca Infotech Pvt. Ltd.",
  ];
  const address = po.shippingSameAsBilling
    ? po.shippingAddress || po.billingAddress || po.sellerAddress
    : po.shippingAddress;
  const city = po.shippingSameAsBilling
    ? po.shippingCity || po.billingCity || po.sellerCity
    : po.shippingCity;
  const state = po.shippingSameAsBilling
    ? po.shippingState || po.billingState || po.sellerState
    : po.shippingState;
  const pincode = po.shippingSameAsBilling
    ? po.shippingPincode || po.billingPincode || po.sellerPincode
    : po.shippingPincode;

  if (trimOrNull(address)) lines.push(address!.trim());

  const locality = [city, state, pincode]
    .map((part) => trimOrNull(part))
    .filter(Boolean)
    .join(", ");
  if (locality) lines.push(locality);
  return lines;
}

/** PO PDF: vendor in the recipient slot, followed by the two company addresses. */
function buildPoAddressCards(
  po: PurchaseOrderExportContext["po"],
): AddressCardData[] {
  return [
    { title: "Billing Address", lines: buildBillingAddressLines(po) },
    {
      title: "Shipping Address",
      lines: buildCompanyDeliveryAddressLines(po),
    },
  ];
}

const PO_TITLE_HEIGHT = 20;
const PO_BODY_FONT_SIZE = FONT_SIZES.body;

function useUniformPurchaseOrderFontSize(doc: PDFDoc) {
  const setFontSize = doc.fontSize.bind(doc);
  let allowTitleSize = false;

  doc.fontSize = ((size: number) => {
    return setFontSize(allowTitleSize ? size : PO_BODY_FONT_SIZE);
  }) as typeof doc.fontSize;

  return {
    withTitleSize<T>(draw: () => T): T {
      allowTitleSize = true;
      try {
        return draw();
      } finally {
        allowTitleSize = false;
      }
    },
  };
}

function paintPurchaseOrderTitle(doc: PDFDoc, y: number, pageW: number): number {
  const x0 = contentLeft();
  doc.font(FONTS.bold).fontSize(FONT_SIZES.documentTitle).fillColor(COLORS.text);
  doc.text("PURCHASE ORDER", x0, y, { width: pageW, align: "center" });
  return y + PO_TITLE_HEIGHT;
}

function buildPoMetaCells(po: PurchaseOrderExportContext["po"]) {
  const cells = [
    { label: "PO No.", value: po.poNo },
    { label: "Dated", value: formatQuoteDate(po.issueDate) },
    { label: "Valid Until", value: formatQuoteDate(po.validUntil) },
  ];
  if (po.branch) {
    cells.push({
      label: "Branch",
      value: `${po.branch.name} (${po.branch.code})`,
    });
  }
  if (po.sourceQuotation?.quoteNo) {
    cells.push({
      label: "Quotation",
      value: po.sourceQuotation.quoteNo,
    });
  }
  return cells;
}

/**
 * Adapts PO data to the shape read by the shared invoice-table renderer.
 */
function buildTableInput(po: PurchaseOrderExportContext["po"]) {
  return {
    lineItems: po.lineItems.map((item) => ({
      ...item,
      sku: null,
      warrantyMonths: null,
      warrantyNotes: null,
      module: null,
    })),
    isInterState: po.isInterState,
    cgstAmount: Number(po.cgstAmount),
    sgstAmount: Number(po.sgstAmount),
    igstAmount: Number(po.igstAmount),
    taxTotal: Number(po.taxTotal),
    discountTotal: Number(po.discountTotal),
    subtotal: Number(po.subtotal),
    grandTotal: Number(po.grandTotal),
  };
}

import { selectPurchaseOrderPdfTerms } from "./terms.mts";

/** Resolve the displayable terms lines for a purchase order PDF, preserving legacy fallback only when termsCategory is null. */
export function resolvePurchaseOrderPdfTermsLines(
  terms: string | null | undefined,
  termsCategory?: string | null,
  legacyDefaultTerms?: string | null,
): string[] {
  const termsText = selectPurchaseOrderPdfTerms(
    terms,
    termsCategory,
    legacyDefaultTerms,
  );
  return termsText ? formatTermsDisplayLines(termsText) : [];
}

export async function generatePurchaseOrderPdf(
  context: PurchaseOrderExportContext,
): Promise<Buffer> {
  const { po, organization } = context;
  const settings = organization.settings ?? {};

  const logoPath = resolveUploadPath(organization.logoUrl);
  const bannerPath =
    resolveStoredImagePath(settings, "quotationHeaderPath") ||
    resolveStoredImagePath(settings, "letterheadPath") ||
    resolveStoredImagePath(settings, "headerBannerPath");
  const footerPath = resolveStoredImagePath(settings, "footerImagePath");

  const [logo, headerBanner, footerImage] = await Promise.all([
    logoPath ? loadPdfEmbedImage(logoPath) : Promise.resolve(null),
    bannerPath ? loadPdfEmbedImage(bannerPath) : Promise.resolve(null),
    footerPath ? loadPdfEmbedImage(footerPath) : Promise.resolve(null),
  ]);

  const letterhead: LetterheadAssets = {
    headerBanner,
    logo,
    textLines:
      headerBanner || logo
        ? []
        : buildLetterheadFallbackLines(organization, settings),
  };

  const from = context.fromSignOff;
  const vendorLines = buildToVendorLines(po.vendor);
  const metaCells = buildPoMetaCells(po);
  const addressCards = buildPoAddressCards(po);

  const hasFrom = Boolean(
    from.fromName || from.fromTitle || from.fromPhone || from.fromEmail,
  );

  const termLines = resolvePurchaseOrderPdfTermsLines(
    po.terms,
    po.termsCategory,
    typeof settings.purchaseOrderDefaultTerms === "string"
      ? settings.purchaseOrderDefaultTerms
      : undefined,
  );

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const tableInput = buildTableInput(po) as any;

  const pdfTitle = purchaseOrderPdfFilename(po.vendor.name, po.issueDate).replace(
    /\.pdf$/i,
    "",
  );

  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      margin: 0,
      size: "A4",
      bufferPages: true,
      info: {
        Title: pdfTitle,
        Author: organization.name,
        Subject: `Purchase Order ${po.poNo}`,
      },
    });

    registerQuotationPdfFonts(doc);
    const purchaseOrderTypography = useUniformPurchaseOrderFontSize(doc);

    const chunks: Buffer[] = [];
    doc.on("data", (chunk) => chunks.push(chunk));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);

    const pageW = letterContentWidth(doc.page.width);
    const footerImageHeight = measureFooterImageHeight(doc, footerImage);
    setFooterImageReserve(
      doc,
      footerImageHeight > 0 ? footerImageHeight + FOOTER_IMAGE_GAP : 0,
    );

    const redrawPageTop = () => drawLetterhead(doc, letterhead);
    const blockGap = SPACING.blockGap;

    let state = createLayoutState(doc, redrawPageTop(), pageW, redrawPageTop);

    state = renderBlock(
      state,
      () => PO_TITLE_HEIGHT,
      (d, y) =>
        purchaseOrderTypography.withTitleSize(() =>
          paintPurchaseOrderTitle(d, y, pageW),
        ),
      blockGap,
    );

    state = renderBlock(
      state,
      (d) => measureSellerMetaHeight(d, pageW, vendorLines, metaCells, false, "To:"),
      (d, y) => paintSellerMetaBlock(d, y, pageW, vendorLines, metaCells, false, "To:"),
      blockGap,
    );

    const poTableOpts = {
      hsnHeader: "SKU / HSN",
      preserveDescription: true,
    };
  const tableVisibility = {
    showSkuHsn: po.showSkuHsn,
    showUom: true,
    showDiscount: po.showDiscount,
    gstEnabled: po.gstEnabled,
    singleTotalPricing: false,
    showPurchasePrice: false,
    showInternalNote: false,
  };

    state = renderBlock(
      state,
      (d) =>
        measureInvoiceTableHeight(
          d,
          pageW,
          tableInput,
          undefined,
          tableVisibility,
          poTableOpts,
        ),
      (d, y) =>
        drawInvoiceTable(
          d,
          y,
          pageW,
          tableInput,
          redrawPageTop,
          undefined,
          tableVisibility,
          poTableOpts,
        ),
      blockGap,
    );

    state = renderBlock(
      state,
      (d) => measureAmountInWordsHeight(d, pageW, Number(po.grandTotal)),
      (d, y) => paintAmountInWords(d, y, pageW, Number(po.grandTotal)),
      blockGap,
    );

    if (termLines.length > 0) {
      state = renderBlock(
        state,
        (d) => measureCompactTermsHeight(d, pageW, termLines),
        (d, y) => paintCompactTerms(d, y, pageW, termLines),
        blockGap,
      );
    }

    state = renderBlock(
      state,
      (d) => measureAddressCardsHeight(d, pageW, addressCards),
      (d, y) => paintAddressCards(d, y, pageW, addressCards),
      blockGap,
    );

    if (hasFrom) {
      state = renderBlock(
        state,
        (d) =>
          measureQuoteFooterHeight(d, pageW, [], [], "", organization.name, from),
        (d, y) =>
          paintQuoteFooter(
            d,
            y,
            pageW,
            [],
            [],
            "",
            organization.name,
            from,
            redrawPageTop,
          ),
        0,
      );
    }

    void state;

    const range = doc.bufferedPageRange();
    const pageTotal = range.count;
    for (let i = 0; i < pageTotal; i++) {
      doc.switchToPage(range.start + i);
      drawFooter(doc, i + 1, pageTotal, footerImage);
    }

    doc.end();
  });
}
