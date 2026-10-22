import { COLORS, FONTS, FONT_SIZES, SPACING } from "../constants/index.mts";
import { drawFittedImage, measureFittedImageSize } from "../utils/fitImage.mts";
import type { PDFDoc } from "../types.mts";

/** Breathing room between the uploaded footer artwork and page number. */
export const FOOTER_IMAGE_GAP = 4;
const PAGE_LABEL_BOTTOM_PAD = 2;

export function measureFooterImageHeight(
  doc: PDFDoc,
  footerImage: Buffer | string | null,
): number {
  if (!footerImage) return 0;
  return measureFittedImageSize(
    doc,
    footerImage,
    doc.page.width,
    Number.POSITIVE_INFINITY,
    true,
  ).height;
}

export function drawFooter(
  doc: PDFDoc,
  pageIndex: number,
  pageTotal: number,
  footerImage: Buffer | string | null,
  pageNumberFontSize: number = FONT_SIZES.footer,
): void {
  const imageHeight = measureFooterImageHeight(doc, footerImage);
  const pageLabelY =
    doc.page.height -
    SPACING.marginBottom -
    pageNumberFontSize -
    PAGE_LABEL_BOTTOM_PAD;
  const imageTop =
    pageLabelY - (imageHeight > 0 ? FOOTER_IMAGE_GAP : 0) - imageHeight;

  if (footerImage && imageHeight > 0) {
    drawFittedImage(
      doc,
      footerImage,
      0,
      imageTop,
      doc.page.width,
      Number.POSITIVE_INFINITY,
      "left",
      true,
    );
  }

  doc.font(FONTS.regular).fontSize(pageNumberFontSize).fillColor(COLORS.muted);
  doc.text(`Page ${pageIndex} of ${pageTotal}`, 0, pageLabelY, {
    width: doc.page.width,
    align: "center",
    lineBreak: false,
    height: pageNumberFontSize + 2,
  });

  doc.fillColor(COLORS.text);
}
