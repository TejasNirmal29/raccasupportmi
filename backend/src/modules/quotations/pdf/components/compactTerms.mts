import { QUOTATION_EXPORT_SECTIONS } from "../../export-sections.mts";
import { COLORS, FONTS, FONT_SIZES, STROKE } from "../constants/index.mts";
import { contentLeft } from "../utils/pagination.mts";
import type { PDFDoc } from "../types.mts";

const PAD = 8;
const TITLE_H = 14;
const LINE_GAP = 2;

function measureTermsBodyHeight(doc: PDFDoc, pageW: number, termLines: string[]): number {
  doc.font(FONTS.regular).fontSize(FONT_SIZES.small);
  const textW = pageW - PAD * 2;
  let h = 0;
  for (const line of termLines) {
    h += doc.heightOfString(line, { width: textW, lineGap: LINE_GAP }) + LINE_GAP;
  }
  return h;
}

export function measureCompactTermsHeight(
  doc: PDFDoc,
  pageW: number,
  termLines: string[],
): number {
  if (termLines.length === 0) return 0;
  return TITLE_H + 4 + measureTermsBodyHeight(doc, pageW, termLines) + PAD;
}

export function paintCompactTerms(
  doc: PDFDoc,
  y: number,
  pageW: number,
  termLines: string[],
): number {
  if (termLines.length === 0) return y;

  const x0 = contentLeft();
  const blockH = measureCompactTermsHeight(doc, pageW, termLines);
  const textW = pageW - PAD * 2;

  doc.rect(x0, y, pageW, TITLE_H).fillColor(COLORS.tableHeaderFill).fill();
  doc.rect(x0, y, pageW, blockH).strokeColor(COLORS.border).lineWidth(STROKE.box).stroke();

  doc.font(FONTS.bold).fontSize(FONT_SIZES.cardTitle).fillColor(COLORS.text);
  doc.text(QUOTATION_EXPORT_SECTIONS.terms, x0 + PAD, y + 3, { width: textW });

  let cursor = y + TITLE_H + 4;
  doc.font(FONTS.regular).fontSize(FONT_SIZES.small).fillColor(COLORS.text);
  for (const line of termLines) {
    doc.text(line, x0 + PAD, cursor, { width: textW, lineGap: LINE_GAP });
    cursor += doc.heightOfString(line, { width: textW, lineGap: LINE_GAP }) + LINE_GAP;
  }

  doc.fillColor(COLORS.text);
  return y + blockH;
}
