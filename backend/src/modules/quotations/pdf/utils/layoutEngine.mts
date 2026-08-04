import { COLORS, STROKE } from "../constants/index.mts";
import type { PDFDoc } from "../types.mts";

export function fillRect(doc: PDFDoc, x: number, y: number, w: number, h: number, fill: string): void {
  doc.rect(x, y, w, h).fillColor(fill).fill();
}

export function strokeRect(
  doc: PDFDoc,
  x: number,
  y: number,
  w: number,
  h: number,
  color = COLORS.border,
  lineWidth = STROKE.box,
): void {
  doc.rect(x, y, w, h).strokeColor(color).lineWidth(lineWidth).stroke();
}

export function drawCardShell(
  doc: PDFDoc,
  x: number,
  y: number,
  w: number,
  h: number,
  fill = COLORS.white,
): void {
  fillRect(doc, x, y, w, h, fill);
  strokeRect(doc, x, y, w, h);
}
