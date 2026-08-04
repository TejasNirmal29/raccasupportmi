import type { QuoteMetaCell } from "../../export-dataBuilders.mts";
import { LETTER_META_LEFT_SHARE } from "../../quotation-letter-common.mts";
import { COLORS, FONTS, FONT_SIZES, STROKE } from "../constants/index.mts";
import { contentLeft } from "../utils/pagination.mts";
import type { PDFDoc } from "../types.mts";

const PAD = 8;
const META_LABEL_H = 10;

function measureTextBlock(doc: PDFDoc, lines: string[], width: number): number {
  doc.font(FONTS.regular).fontSize(FONT_SIZES.body);
  let h = PAD;
  for (const line of lines) {
    h += doc.heightOfString(line, { width: width - PAD * 2, lineGap: 1 }) + 2;
  }
  return h + PAD;
}

function measureMetaCellHeight(doc: PDFDoc, colW: number, label: string, value: string): number {
  doc.font(FONTS.bold).fontSize(FONT_SIZES.label);
  const labelH = doc.heightOfString(label, { width: colW - PAD * 2 });
  doc.font(FONTS.regular).fontSize(FONT_SIZES.body);
  const valueH = doc.heightOfString(value, { width: colW - PAD * 2, lineGap: 1 });
  return Math.max(META_LABEL_H + valueH, labelH + valueH) + 6;
}

function measureMetaGridHeight(doc: PDFDoc, colW: number, metaCells: QuoteMetaCell[]): number {
  let h = PAD;
  for (let i = 0; i < metaCells.length; i += 2) {
    const left = metaCells[i];
    const right = metaCells[i + 1];
    const leftH = left ? measureMetaCellHeight(doc, colW, left.label, left.value) : 0;
    const rightH = right ? measureMetaCellHeight(doc, colW, right.label, right.value) : 0;
    h += Math.max(leftH, rightH);
  }
  return h + PAD;
}

export function measureSellerMetaHeight(
  doc: PDFDoc,
  pageW: number,
  sellerLines: string[],
  metaCells: QuoteMetaCell[],
): number {
  const leftW = pageW * LETTER_META_LEFT_SHARE;
  const rightW = pageW - leftW;
  const colW = rightW / 2;
  return Math.max(measureTextBlock(doc, sellerLines, leftW), measureMetaGridHeight(doc, colW, metaCells));
}

export function paintSellerMetaBlock(
  doc: PDFDoc,
  y: number,
  pageW: number,
  sellerLines: string[],
  metaCells: QuoteMetaCell[],
): number {
  const x0 = contentLeft();
  const leftW = pageW * LETTER_META_LEFT_SHARE;
  const rightW = pageW - leftW;
  const colW = rightW / 2;
  const blockH = Math.max(
    measureTextBlock(doc, sellerLines, leftW),
    measureMetaGridHeight(doc, colW, metaCells),
  );

  doc.rect(x0, y, pageW, blockH).strokeColor(COLORS.border).lineWidth(STROKE.box).stroke();
  doc.moveTo(x0 + leftW, y)
    .lineTo(x0 + leftW, y + blockH)
    .strokeColor(COLORS.border)
    .lineWidth(STROKE.box)
    .stroke();

  let leftY = y + PAD;
  doc.font(FONTS.bold).fontSize(FONT_SIZES.body).fillColor(COLORS.text);
  if (sellerLines[0]) {
    doc.text(sellerLines[0], x0 + PAD, leftY, { width: leftW - PAD * 2 });
    leftY += doc.heightOfString(sellerLines[0], { width: leftW - PAD * 2 }) + 3;
  }
  doc.font(FONTS.regular).fontSize(FONT_SIZES.body).fillColor(COLORS.text);
  for (let i = 1; i < sellerLines.length; i++) {
    const line = sellerLines[i]!;
    doc.text(line, x0 + PAD, leftY, { width: leftW - PAD * 2, lineGap: 1 });
    leftY += doc.heightOfString(line, { width: leftW - PAD * 2, lineGap: 1 }) + 2;
  }

  let metaY = y + PAD;
  for (let i = 0; i < metaCells.length; i += 2) {
    const left = metaCells[i];
    const right = metaCells[i + 1];
    const leftH = left ? measureMetaCellHeight(doc, colW, left.label, left.value) : 0;
    const rightH = right ? measureMetaCellHeight(doc, colW, right.label, right.value) : 0;
    const rowH = Math.max(leftH, rightH);

    for (let c = 0; c < 2; c++) {
      const cell = metaCells[i + c];
      if (!cell) continue;
      const cx = x0 + leftW + c * colW;
      doc.rect(cx, metaY, colW, rowH).strokeColor(COLORS.border).lineWidth(STROKE.table).stroke();
      doc.font(FONTS.bold).fontSize(FONT_SIZES.label).fillColor(COLORS.muted);
      doc.text(cell.label, cx + PAD, metaY + 2, { width: colW - PAD * 2 });
      doc.font(FONTS.regular).fontSize(FONT_SIZES.body).fillColor(COLORS.text);
      doc.text(cell.value, cx + PAD, metaY + META_LABEL_H + 2, { width: colW - PAD * 2, lineGap: 1 });
    }
    metaY += rowH;
  }

  doc.fillColor(COLORS.text);
  return y + blockH;
}
