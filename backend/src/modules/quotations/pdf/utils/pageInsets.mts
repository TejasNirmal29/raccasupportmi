import { FONT_SIZES } from "../constants/fonts.mts";
import type { PDFDoc } from "../types.mts";

// Match the page-label baseline padding in components/footer.mts.
const FOOTER_TEXT_RESERVE = FONT_SIZES.footer + 2;
const footerImageReserves = new WeakMap<PDFDoc, number>();

export function setFooterImageReserve(doc: PDFDoc, imageHeight: number): void {
  footerImageReserves.set(doc, Math.max(0, imageHeight));
}

export function footerContentReserve(doc: PDFDoc): number {
  return FOOTER_TEXT_RESERVE + (footerImageReserves.get(doc) ?? 0);
}
