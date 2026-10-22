import PDFDocument from "pdfkit";
import { quotationPdfFilename } from "@/lib/export-filename.mts";
import type { QuotationPdfContext } from "../interface.mts";
import {
  buildCustomerAddressLines,
  loadPdfEmbedImage,
  letterContentWidth,
  resolveLetterContent,
  resolveQuotationHeaderBannerPath,
  resolveQuotationLogoPath,
} from "../quotation-letter-common.mts";
import {
  drawFooter,
  FOOTER_IMAGE_GAP,
  measureFooterImageHeight,
} from "./components/footer.mts";
import { drawLetterhead, type LetterheadAssets } from "./components/letterhead.mts";
import { buildLetterheadFallbackLines } from "../export-dataBuilders.mts";
import { renderQuotationBody } from "./renderQuotationBody.mts";
import { registerQuotationPdfFonts } from "./utils/pdfFonts.mts";
import { FONT_SIZES } from "./constants/index.mts";
import { setFooterImageReserve } from "./utils/pageInsets.mts";
import type { RedrawPageTop } from "./types.mts";
import type { QuotationPdfDocumentType } from "./document-type.mts";

async function loadEmbedImage(path: string | null): Promise<Buffer | string | null> {
  if (!path) return null;
  return loadPdfEmbedImage(path);
}

export async function generateQuotationPdf(
  context: QuotationPdfContext,
  documentType: QuotationPdfDocumentType = "PROFORMA_INVOICE",
): Promise<Buffer> {
  const { quotation, organization } = context;
  const settings = organization.settings ?? {};
  const letter = resolveLetterContent(context);

  const [headerBanner, logo, footerImage] = await Promise.all([
    loadEmbedImage(resolveQuotationHeaderBannerPath(context)),
    loadEmbedImage(resolveQuotationLogoPath(context)),
    loadEmbedImage(letter.footerPath),
  ]);

  const letterhead: LetterheadAssets = {
    headerBanner,
    logo,
    textLines:
      headerBanner || logo
        ? []
        : buildLetterheadFallbackLines(
            organization,
            settings,
            documentType !== "QUOTATION",
          ),
  };

  const customerLines = buildCustomerAddressLines(quotation.customer);

  const pdfTitle = quotationPdfFilename(
    quotation.customer.companyName,
    quotation.issueDate,
  ).replace(/\.pdf$/i, "");

  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      margin: 0,
      size: "A4",
      bufferPages: true,
      info: {
        Title: `${documentType === "QUOTATION" ? "Quotation" : "Proforma Invoice"} - ${pdfTitle}`,
        Author: organization.name,
        Subject: letter.subject,
      },
    });

    registerQuotationPdfFonts(doc);
    const footerImageHeight = measureFooterImageHeight(doc, footerImage);
    setFooterImageReserve(
      doc,
      footerImageHeight > 0 ? footerImageHeight + FOOTER_IMAGE_GAP : 0,
    );

    const chunks: Buffer[] = [];
    doc.on("data", (chunk) => chunks.push(chunk));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);

    const pageW = letterContentWidth(doc.page.width);
    const redrawPageTop: RedrawPageTop = () => drawLetterhead(doc, letterhead);

    renderQuotationBody({
      doc,
      pageW,
      quotation,
      organization,
      settings,
      letter,
      redrawPageTop,
      customerLines,
      documentType,
    });

    const range = doc.bufferedPageRange();
    const pageTotal = range.count;
    for (let i = 0; i < pageTotal; i++) {
      doc.switchToPage(range.start + i);
      drawFooter(
        doc,
        i + 1,
        pageTotal,
        footerImage,
        documentType === "QUOTATION" ? FONT_SIZES.body : undefined,
      );
    }

    doc.end();
  });
}
