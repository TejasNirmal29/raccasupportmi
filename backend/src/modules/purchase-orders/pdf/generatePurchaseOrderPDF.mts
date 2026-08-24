import PDFDocument from "pdfkit";
import fs from "fs";
import { purchaseOrderPdfFilename } from "@/lib/export-filename.mts";
import {
  letterContentWidth,
  loadPdfEmbedImage,
  resolveStoredImagePath,
  formatQuoteDate,
  formatTermsDisplayLines,
  orgSetting,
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
  buildQuotationSellerLines,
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
import type { FromSignOff } from "../../quotations/from-signoff.mts";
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

/** Sign-off from quotation company settings (Racca has no org settings bag). */
function resolvePoFromSignOff(
  settings: Record<string, unknown>,
): FromSignOff {
  return {
    fromName: orgSetting(settings, "quotationSignatoryName") || null,
    fromTitle: orgSetting(settings, "quotationSignatoryTitle") || null,
    fromPhone: orgSetting(settings, "quotationContactPhone") || null,
    fromEmail: orgSetting(settings, "quotationContactEmail") || null,
  };
}

/** TO = vendor with full available address block (no truncation). */
function buildToVendorLines(
  vendor: PurchaseOrderExportContext["po"]["vendor"],
): string[] {
  const lines: string[] = [trimOrNull(vendor.name) ?? "—"];

  if (vendor.vendorCode?.trim()) {
    lines.push(`Code: ${vendor.vendorCode.trim()}`);
  }
  if (vendor.contactName?.trim()) lines.push(vendor.contactName.trim());
  if (vendor.address?.trim()) lines.push(vendor.address.trim());

  const locality = [vendor.city, vendor.state, vendor.pincode]
    .map((p) => trimOrNull(p))
    .filter(Boolean)
    .join(", ");
  if (locality) lines.push(locality);

  if (vendor.contactPhone?.trim()) lines.push(`Ph: ${vendor.contactPhone.trim()}`);
  if (vendor.primaryEmail?.trim()) lines.push(vendor.primaryEmail.trim());
  if (vendor.gstNumber?.trim()) lines.push(`GSTIN: ${vendor.gstNumber.trim()}`);

  return lines;
}

/**
 * Delivery address card — branch billing fields.
 */
function buildCompanyAddressLines(
  po: PurchaseOrderExportContext["po"],
): string[] {
  const name = trimOrNull(po.billingCompanyName) || "—";
  const lines: string[] = [name];

  if (trimOrNull(po.billingContactName)) lines.push(po.billingContactName!.trim());
  const street = trimOrNull(po.billingAddress);
  if (street) lines.push(street);

  const locality = [po.billingCity, po.billingState, po.billingPincode]
    .map((p) => trimOrNull(p))
    .filter(Boolean)
    .join(", ");
  if (locality) lines.push(locality);

  if (trimOrNull(po.billingPhone)) lines.push(`Ph: ${po.billingPhone!.trim()}`);
  if (trimOrNull(po.billingGstNumber)) {
    lines.push(`GSTIN: ${po.billingGstNumber!.trim()}`);
  }

  return lines;
}

/** PO PDF cards: TO (vendor) + Company address. */
function buildPoAddressCards(
  po: PurchaseOrderExportContext["po"],
): AddressCardData[] {
  return [
    { title: "TO", lines: buildToVendorLines(po.vendor) },
    { title: "Company Delivery Address", lines: buildCompanyAddressLines(po) },
  ];
}

const PO_TITLE_HEIGHT = 20;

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
    discountTotal: Number(po.discountTotal),
    subtotal: Number(po.subtotal),
    grandTotal: Number(po.grandTotal),
  };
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

  const sellerLines = buildQuotationSellerLines(organization, settings);
  const metaCells = buildPoMetaCells(po);
  const addressCards = buildPoAddressCards(po);

  const from = resolvePoFromSignOff(settings);
  const hasFrom = Boolean(
    from.fromName || from.fromTitle || from.fromPhone || from.fromEmail,
  );

  const termsText =
    po.terms?.trim() ||
    (typeof settings.purchaseOrderDefaultTerms === "string"
      ? settings.purchaseOrderDefaultTerms.trim()
      : "") ||
    (typeof settings.quotationDefaultTerms === "string"
      ? settings.quotationDefaultTerms.trim()
      : "");
  const termLines = termsText ? formatTermsDisplayLines(termsText) : [];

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
      (d, y) => paintPurchaseOrderTitle(d, y, pageW),
      blockGap,
    );

    state = renderBlock(
      state,
      (d) => measureSellerMetaHeight(d, pageW, sellerLines, metaCells),
      (d, y) => paintSellerMetaBlock(d, y, pageW, sellerLines, metaCells),
      blockGap,
    );

    state = renderBlock(
      state,
      (d) => measureAddressCardsHeight(d, pageW, addressCards),
      (d, y) => paintAddressCards(d, y, pageW, addressCards),
      blockGap,
    );

    const poTableOpts = {
      maxDetailLines: 200,
      hsnHeader: "SKU / HSN",
      preserveDescription: true,
    };

    state = renderBlock(
      state,
      (d) => measureInvoiceTableHeight(d, pageW, tableInput, undefined, true, poTableOpts),
      (d, y) =>
        drawInvoiceTable(
          d,
          y,
          pageW,
          tableInput,
          redrawPageTop,
          undefined,
          true,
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
