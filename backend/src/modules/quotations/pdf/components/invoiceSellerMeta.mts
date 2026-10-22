import type { QuoteMetaCell } from "../../export-dataBuilders.mts";
import { LETTER_META_LEFT_SHARE } from "../../quotation-letter-common.mts";
import { COLORS, FONTS, FONT_SIZES, STROKE } from "../constants/index.mts";
import { contentLeft } from "../utils/pagination.mts";
import type { PDFDoc } from "../types.mts";

const PAD = 8;
const META_LABEL_H = 10;

function measureTextBlock(
  doc: PDFDoc,
  lines: string[],
  width: number,
  pad: number,
  compact: boolean,
  addressHeading?: string,
): number {
  doc.font(FONTS.regular).fontSize(FONT_SIZES.body);
  let h = pad;
  if (addressHeading) {
    doc.font(FONTS.bold).fontSize(FONT_SIZES.body);
    h += doc.heightOfString(addressHeading, { width: width - pad * 2 }) + (compact ? 1 : 2);
  }
  doc.font(FONTS.regular).fontSize(FONT_SIZES.body);
  for (const line of lines) {
    h += doc.heightOfString(line, { width: width - pad * 2, lineGap: 1 }) + (compact ? 1 : 2);
  }
  return h + pad;
}

function measureMetaCellHeight(
  doc: PDFDoc,
  colW: number,
  label: string,
  value: string,
  pad: number,
  compact: boolean,
): number {
  doc.font(FONTS.bold).fontSize(compact ? FONT_SIZES.body : FONT_SIZES.label);
  const labelH = doc.heightOfString(label, { width: colW - pad * 2 });
  doc.font(FONTS.regular).fontSize(FONT_SIZES.body);
  const valueH = doc.heightOfString(value, { width: colW - pad * 2, lineGap: 1 });
  const labelHeight = compact ? FONT_SIZES.body + 2 : META_LABEL_H;
  return Math.max(labelHeight + valueH, labelH + valueH) + (compact ? 3 : 6);
}

function measureMetaGridHeight(
  doc: PDFDoc,
  colW: number,
  metaCells: QuoteMetaCell[],
  pad: number,
  compact: boolean,
): number {
  let h = pad;
  for (let i = 0; i < metaCells.length; i += 2) {
    const left = metaCells[i];
    const right = metaCells[i + 1];
    const leftH = left ? measureMetaCellHeight(doc, colW, left.label, left.value, pad, compact) : 0;
    const rightH = right ? measureMetaCellHeight(doc, colW, right.label, right.value, pad, compact) : 0;
    h += Math.max(leftH, rightH);
  }
  return h + pad;
}

export function measureSellerMetaHeight(
  doc: PDFDoc,
  pageW: number,
  sellerLines: string[],
  metaCells: QuoteMetaCell[],
  compact = false,
  addressHeading?: string,
): number {
  const pad = compact ? 4 : PAD;
  const leftW = pageW * LETTER_META_LEFT_SHARE;
  const rightW = pageW - leftW;
  const colW = rightW / 2;
  return Math.max(
    measureTextBlock(doc, sellerLines, leftW, pad, compact, addressHeading),
    measureMetaGridHeight(doc, colW, metaCells, pad, compact),
  );
}

export function paintSellerMetaBlock(
  doc: PDFDoc,
  y: number,
  pageW: number,
  sellerLines: string[],
  metaCells: QuoteMetaCell[],
  compact = false,
  addressHeading?: string,
): number {
  const pad = compact ? 4 : PAD;
  const labelHeight = compact ? FONT_SIZES.body + 2 : META_LABEL_H;
  const textInset = compact ? 1 : 2;
  const x0 = contentLeft();
  const leftW = pageW * LETTER_META_LEFT_SHARE;
  const rightW = pageW - leftW;
  const colW = rightW / 2;
  const blockH = Math.max(
    measureTextBlock(doc, sellerLines, leftW, pad, compact, addressHeading),
    measureMetaGridHeight(doc, colW, metaCells, pad, compact),
  );

  // Align the header's top and bottom rules across the full address and
  // metadata width.
  doc.moveTo(x0, y).lineTo(x0 + pageW, y);
  doc.moveTo(x0, y).lineTo(x0, y + blockH);
  doc.moveTo(x0, y + blockH).lineTo(x0 + pageW, y + blockH);
  doc.moveTo(x0 + pageW, y).lineTo(x0 + pageW, y + blockH);
  doc.strokeColor(COLORS.border).lineWidth(STROKE.box).stroke();
  doc.moveTo(x0 + leftW, y)
    .lineTo(x0 + leftW, y + blockH)
    .strokeColor(COLORS.border)
    .lineWidth(STROKE.box)
    .stroke();

  let leftY = y + pad;
  if (addressHeading) {
    doc.font(FONTS.bold).fontSize(FONT_SIZES.body).fillColor(COLORS.text);
    doc.text(addressHeading, x0 + pad, leftY, { width: leftW - pad * 2 });
    leftY += doc.heightOfString(addressHeading, { width: leftW - pad * 2 }) + (compact ? 1 : 2);
  }
  doc.font(FONTS.bold).fontSize(FONT_SIZES.body).fillColor(COLORS.text);
  if (sellerLines[0]) {
    doc.text(sellerLines[0], x0 + pad, leftY, { width: leftW - pad * 2 });
    leftY += doc.heightOfString(sellerLines[0], { width: leftW - pad * 2 }) + (compact ? 2 : 3);
  }
  doc.font(FONTS.regular).fontSize(FONT_SIZES.body).fillColor(COLORS.text);
  for (let i = 1; i < sellerLines.length; i++) {
    const line = sellerLines[i]!;
    doc.text(line, x0 + pad, leftY, { width: leftW - pad * 2, lineGap: 1 });
    leftY += doc.heightOfString(line, { width: leftW - pad * 2, lineGap: 1 }) + (compact ? 1 : 2);
  }

  let metaY = y + pad;
  const lastMetaRow = Math.floor((metaCells.length - 1) / 2);
  for (let i = 0; i < metaCells.length; i += 2) {
    const left = metaCells[i];
    const right = metaCells[i + 1];
    const leftH = left ? measureMetaCellHeight(doc, colW, left.label, left.value, pad, compact) : 0;
    const rightH = right ? measureMetaCellHeight(doc, colW, right.label, right.value, pad, compact) : 0;
    const rowH = Math.max(leftH, rightH);

    for (let c = 0; c < 2; c++) {
      const cell = metaCells[i + c];
      if (!cell) continue;
      const cx = x0 + leftW + c * colW;
      const isFirstMetaRow = i === 0;
      const isLastMetaRow = i / 2 === lastMetaRow;
      if (isFirstMetaRow || isLastMetaRow) {
        // Leave the grid's top and bottom edges open while retaining its sides
        // and the separators between metadata rows.
        if (!isFirstMetaRow) {
          doc.moveTo(cx, metaY).lineTo(cx + colW, metaY);
        }
        if (!isLastMetaRow) {
          doc.moveTo(cx, metaY + rowH).lineTo(cx + colW, metaY + rowH);
        }
        doc.moveTo(cx, metaY).lineTo(cx, metaY + rowH);
        doc.moveTo(cx + colW, metaY).lineTo(cx + colW, metaY + rowH);
        doc.strokeColor(COLORS.border).lineWidth(STROKE.table).stroke();
      } else {
        doc.rect(cx, metaY, colW, rowH).strokeColor(COLORS.border).lineWidth(STROKE.table).stroke();
      }
      doc.font(FONTS.bold)
        .fontSize(compact ? FONT_SIZES.body : FONT_SIZES.label)
        .fillColor(COLORS.muted);
      doc.text(cell.label, cx + pad, metaY + textInset, { width: colW - pad * 2 });
      doc.font(FONTS.regular).fontSize(FONT_SIZES.body).fillColor(COLORS.text);
      doc.text(cell.value, cx + pad, metaY + labelHeight + textInset, { width: colW - pad * 2, lineGap: 1 });
    }
    metaY += rowH;
  }

  // Join the metadata columns' center divider to the full-width header rules.
  const metaCenterX = x0 + leftW + colW;
  doc.moveTo(metaCenterX, y).lineTo(metaCenterX, y + pad);
  doc.moveTo(metaCenterX, metaY).lineTo(metaCenterX, y + blockH);
  doc.strokeColor(COLORS.border).lineWidth(STROKE.table).stroke();

  doc.fillColor(COLORS.text);
  return y + blockH;
}
