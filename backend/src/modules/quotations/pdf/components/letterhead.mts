import { COLORS, FONTS, FONT_SIZES, LOGO, SPACING } from "../constants/index.mts";
import { drawFittedImage, measureFittedImageSize } from "../utils/fitImage.mts";
import { contentCenterX, contentLeft, contentWidth } from "../utils/pagination.mts";
import type { PDFDoc } from "../types.mts";

export type LetterheadAssets = {
  headerBanner: Buffer | string | null;
  logo: Buffer | string | null;
  /** Shown only when no header banner and no logo are available. */
  textLines: string[];
};

function letterheadBottomGap(): number {
  return SPACING.logoMarginBottom + SPACING.blockGap;
}

export function measureLetterheadHeight(
  doc: PDFDoc,
  pageW: number,
  assets: LetterheadAssets,
): number {
  // Header banners are edge-to-edge artwork; reserve top spacing only for
  // standalone logos or text fallback so the PDF has no white strip above it.
  let h = assets.headerBanner ? 0 : SPACING.logoMarginTop;

  if (assets.headerBanner) {
    try {
      const fullPageWidth = doc.page.width;
      const { height } = measureFittedImageSize(
        doc,
        assets.headerBanner,
        fullPageWidth,
        Number.POSITIVE_INFINITY,
        true,
      );
      h += height;
      return h + letterheadBottomGap();
    } catch {
      // fall through
    }
  }

  if (assets.logo) {
    try {
      h += measureFittedImageSize(doc, assets.logo, LOGO.width, LOGO.height).height;
      return h + letterheadBottomGap();
    } catch {
      // fall through
    }
  }

  if (assets.textLines.length > 0) {
    doc.font(FONTS.regular).fontSize(FONT_SIZES.companyInfo);
    for (let i = 0; i < assets.textLines.length; i++) {
      const line = assets.textLines[i]!;
      h += doc.heightOfString(line, { width: pageW, align: "center" });
      if (i < assets.textLines.length - 1) h += SPACING.companyLineGap;
    }
  }

  return h + letterheadBottomGap();
}

export function drawLetterhead(doc: PDFDoc, assets: LetterheadAssets): number {
  const pageW = contentWidth(doc);
  const x0 = contentLeft();
  let y = assets.headerBanner ? 0 : SPACING.logoMarginTop;

  if (assets.headerBanner) {
    try {
      const fullPageWidth = doc.page.width;
      const { height } = drawFittedImage(
        doc,
        assets.headerBanner,
        0,
        y,
        fullPageWidth,
        Number.POSITIVE_INFINITY,
        "left",
        true,
      );
      return y + height + letterheadBottomGap();
    } catch {
      // fall through to logo / text
    }
  }

  if (assets.logo) {
    try {
      const { width: drawW, height: drawH } = measureFittedImageSize(
        doc,
        assets.logo,
        LOGO.width,
        LOGO.height,
      );
      const logoX = contentCenterX(doc, drawW);
      doc.image(assets.logo, logoX, y, { width: drawW, height: drawH });
      return y + drawH + letterheadBottomGap();
    } catch {
      // fall through
    }
  }

  if (assets.textLines.length > 0) {
    for (let i = 0; i < assets.textLines.length; i++) {
      const line = assets.textLines[i]!;
      const isName = i === 0;
      doc
        .font(isName ? FONTS.bold : FONTS.regular)
        .fontSize(isName ? FONT_SIZES.companyInfo + 1 : FONT_SIZES.companyInfo)
        .fillColor(isName ? COLORS.text : COLORS.companyInfo);
      doc.text(line, x0, y, { width: pageW, align: "center", lineGap: 0 });
      y += doc.heightOfString(line, { width: pageW, align: "center" });
      if (i < assets.textLines.length - 1) y += SPACING.companyLineGap;
    }
  }

  return y + letterheadBottomGap();
}
