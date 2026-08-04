import { letterContentWidth } from "../../quotation-letter-common.mts";
import { MARGINS, SPACING } from "../constants/index.mts";
import { footerContentReserve } from "./pageInsets.mts";
import type { PDFDoc, RedrawPageTop } from "../types.mts";

export function contentBottom(doc: PDFDoc): number {
  return doc.page.height - SPACING.marginBottom - footerContentReserve(doc);
}

export function contentLeft(): number {
  return MARGINS.left;
}

export function contentWidth(doc: PDFDoc): number {
  return letterContentWidth(doc.page.width);
}

export function ensureSpace(
  doc: PDFDoc,
  y: number,
  needed: number,
  onNewPage: RedrawPageTop,
): number {
  if (y + needed <= contentBottom(doc)) return y;
  doc.addPage();
  return onNewPage();
}

/** Centers an element within the printable content column (matches centered body text). */
export function contentCenterX(doc: PDFDoc, elementWidth: number): number {
  return contentLeft() + (contentWidth(doc) - elementWidth) / 2;
}
