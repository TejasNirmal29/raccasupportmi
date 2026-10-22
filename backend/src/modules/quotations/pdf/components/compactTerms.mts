import { QUOTATION_EXPORT_SECTIONS } from "../../export-sections.mts";
import { COLORS, FONTS, FONT_SIZES, STROKE } from "../constants/index.mts";
import { contentLeft } from "../utils/pagination.mts";
import type { PDFDoc } from "../types.mts";

const PAD = 8;
const TITLE_H = 14;
const LINE_GAP = 2;
type TermsLayoutOptions = { compact?: boolean };

function measureTermsBodyHeight(
  doc: PDFDoc,
  pageW: number,
  termLines: string[],
  compact = false,
): number {
  doc.font(FONTS.regular).fontSize(compact ? FONT_SIZES.body : FONT_SIZES.small);
  const textW = pageW - (compact ? 8 : PAD * 2);
  const lineGap = compact ? 0.5 : LINE_GAP;
  let h = 0;
  for (const line of termLines) {
    h += doc.heightOfString(line, { width: textW, lineGap }) + lineGap;
  }
  return h;
}

export function measureCompactTermsHeight(
  doc: PDFDoc,
  pageW: number,
  termLines: string[],
  options: TermsLayoutOptions = {},
): number {
  if (termLines.length === 0) return 0;
  const compact = options.compact === true;
  const pad = compact ? 6 : PAD;
  const titleH = compact ? 12 : TITLE_H;
  const bodyTopGap = compact ? 5 : 3;
  return titleH + bodyTopGap + measureTermsBodyHeight(doc, pageW, termLines, compact) + pad;
}

export function paintCompactTerms(
  doc: PDFDoc,
  y: number,
  pageW: number,
  termLines: string[],
  options: TermsLayoutOptions = {},
): number {
  if (termLines.length === 0) return y;

  const compact = options.compact === true;
  const pad = compact ? 6 : PAD;
  const titleH = compact ? 12 : TITLE_H;
  const bodyTopGap = compact ? 5 : 3;
  const lineGap = compact ? 0.5 : LINE_GAP;
  const x0 = contentLeft();
  const blockH = measureCompactTermsHeight(doc, pageW, termLines, options);
  const textW = pageW - pad * 2;

  doc.rect(x0, y, pageW, titleH).fillColor(COLORS.tableHeaderFill).fill();
  doc.rect(x0, y, pageW, blockH).strokeColor(COLORS.border).lineWidth(STROKE.box).stroke();

  doc.font(FONTS.bold).fontSize(compact ? FONT_SIZES.body : FONT_SIZES.cardTitle).fillColor(COLORS.text);
  doc.text(QUOTATION_EXPORT_SECTIONS.terms, x0 + pad, y + 2, { width: textW });

  let cursor = y + titleH + bodyTopGap;
  doc.font(FONTS.regular).fontSize(compact ? FONT_SIZES.body : FONT_SIZES.small).fillColor(COLORS.text);
  for (const line of termLines) {
    doc.text(line, x0 + pad, cursor, { width: textW, lineGap });
    cursor += doc.heightOfString(line, { width: textW, lineGap }) + lineGap;
  }

  doc.fillColor(COLORS.text);
  return y + blockH;
}
