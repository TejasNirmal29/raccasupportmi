import { COLORS, FONTS, FONT_SIZES, LAYOUT, SPACING } from "../constants/index.mts";
import type { PDFDoc } from "../types.mts";

const PAD = SPACING.cardPadding;

/** Renders a card title and returns the Y position for body content. */
export function drawCardTitle(
  doc: PDFDoc,
  x: number,
  y: number,
  width: number,
  title: string,
): number {
  doc.font(FONTS.bold).fontSize(FONT_SIZES.cardTitle).fillColor(COLORS.text);
  doc.text(title, x + PAD, y + PAD, { width: width - PAD * 2 });
  return y + PAD + LAYOUT.cardTitleBodyOffset;
}

export function measureTextLinesHeight(
  doc: PDFDoc,
  lines: string[],
  textWidth: number,
  lineGap = 2,
): number {
  doc.font(FONTS.regular).fontSize(FONT_SIZES.body);
  let h = PAD + LAYOUT.cardTitleBodyOffset + PAD;
  for (const line of lines) {
    h += doc.heightOfString(line, { width: textWidth, lineGap: 1 }) + lineGap;
  }
  return Math.max(h, LAYOUT.minAddressCardHeight);
}
