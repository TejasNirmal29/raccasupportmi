import type { BankDetailRow } from "../../export-dataBuilders.mts";
import type { FromSignOff } from "../../from-signoff.mts";
import { hasFromSignOff } from "../../from-signoff.mts";
import { QUOTATION_EXPORT_SECTIONS } from "../../export-sections.mts";
import { COLORS, FONTS, FONT_SIZES, SPACING, STROKE } from "../constants/index.mts";
import { contentLeft, contentBottom, ensureSpace } from "../utils/pagination.mts";
import type { PDFDoc, RedrawPageTop } from "../types.mts";

const PAD_X = 7;
const PAD_Y = 3;
const SECTION_HEADER_H = 17;
const LABEL_W = 50;
const ROW_FONT = FONT_SIZES.body;
const LABEL_FONT = FONT_SIZES.label;
const MIN_ROW_H = 13;
const PAN_GAP = 6;
const PAN_ROW_H = 13;
const FROM_GAP = 8;
const FROM_PAD_Y = 7;
const FROM_LINE_GAP = 2;

function softBreakValue(value: string): string {
  if (value.length <= 28) return value;
  if (value.includes("@")) {
    return value.replace("@", "@\n");
  }
  return value.replace(/(.{24})(?=.)/g, "$1\n");
}

function columnLayout(
  pageW: number,
  columnCount: 1 | 2,
): { colW: number; col2X: number } {
  const x0 = contentLeft();
  if (columnCount === 1) {
    return { colW: pageW, col2X: x0 };
  }
  const colW = (pageW - SPACING.cardGap) / 2;
  return { colW, col2X: x0 + colW + SPACING.cardGap };
}

function valueWidth(columnWidth: number): number {
  return columnWidth - PAD_X * 2 - LABEL_W;
}

function measureKvRow(doc: PDFDoc, columnWidth: number, value: string): number {
  doc.font(FONTS.regular).fontSize(ROW_FONT);
  const valueH = doc.heightOfString(softBreakValue(value), {
    width: valueWidth(columnWidth),
    lineGap: 0.5,
  });
  return Math.max(MIN_ROW_H, valueH + PAD_Y * 2);
}

function measureDataRowHeight(
  doc: PDFDoc,
  colW: number,
  left?: BankDetailRow,
  right?: BankDetailRow,
): number {
  const leftH = left ? measureKvRow(doc, colW, left.value) : 0;
  const rightH = right ? measureKvRow(doc, colW, right.value) : 0;
  return Math.max(leftH, rightH, MIN_ROW_H);
}

function paintKvRow(
  doc: PDFDoc,
  x: number,
  y: number,
  columnWidth: number,
  label: string,
  value: string,
  compact = false,
): void {
  const valueW = valueWidth(columnWidth);
  doc.font(FONTS.bold).fontSize(compact ? ROW_FONT : LABEL_FONT).fillColor(COLORS.muted);
  doc.text(`${label}:`, x + PAD_X, y + PAD_Y, {
    width: LABEL_W,
    lineBreak: false,
  });
  doc.font(FONTS.regular).fontSize(ROW_FONT).fillColor(COLORS.text);
  doc.text(softBreakValue(value), x + PAD_X + LABEL_W, y + PAD_Y, {
    width: valueW,
    lineGap: 0.5,
  });
}

function paintSectionHeader(
  doc: PDFDoc,
  y: number,
  x: number,
  colW: number,
  title: string,
  compact = false,
): void {
  doc.rect(x, y, colW, SECTION_HEADER_H).fillColor(COLORS.tableHeaderFill).fill();
  doc
    .rect(x, y, colW, SECTION_HEADER_H)
    .strokeColor(COLORS.border)
    .lineWidth(STROKE.table)
    .stroke();

  doc.font(FONTS.bold).fontSize(compact ? ROW_FONT : FONT_SIZES.cardTitle).fillColor(COLORS.text);
  doc.text(title, x + PAD_X, y + 4, { width: colW - PAD_X * 2 });
  doc.fillColor(COLORS.text);
}

function paintDataRow(
  doc: PDFDoc,
  x: number,
  y: number,
  rowH: number,
  colW: number,
  row?: BankDetailRow,
  compact = false,
): void {
  doc
    .rect(x, y, colW, rowH)
    .strokeColor(COLORS.border)
    .lineWidth(STROKE.table)
    .stroke();
  if (row) paintKvRow(doc, x, y, colW, row.label, row.value, compact);
}

function measureFromBlockHeight(
  doc: PDFDoc,
  pageW: number,
  companyName: string,
  from: FromSignOff,
  compact = false,
): number {
  if (!hasFromSignOff(from)) return 0;
  let h = FROM_GAP + FROM_PAD_Y;
  doc.font(FONTS.bold).fontSize(FONT_SIZES.body);
  h += doc.heightOfString(`From, ${companyName}`, { width: pageW }) + FROM_LINE_GAP;
  if (from.fromName) {
    doc.font(FONTS.regular).fontSize(FONT_SIZES.body);
    h += doc.heightOfString(from.fromName, { width: pageW }) + FROM_LINE_GAP;
  }
  if (from.fromTitle) {
    doc.font(FONTS.bold).fontSize(FONT_SIZES.body);
    h += doc.heightOfString(from.fromTitle, { width: pageW }) + FROM_LINE_GAP;
  }
  const contact = [from.fromPhone, from.fromEmail].filter(Boolean).join(" | ");
  if (contact) {
    doc.font(FONTS.regular).fontSize(compact ? FONT_SIZES.body : FONT_SIZES.small);
    h += doc.heightOfString(contact, { width: pageW });
  }
  return h + FROM_PAD_Y;
}

function paintFromBlock(
  doc: PDFDoc,
  y: number,
  pageW: number,
  companyName: string,
  from: FromSignOff,
  compact = false,
): number {
  if (!hasFromSignOff(from)) return y;
  const x0 = contentLeft();
  y += FROM_GAP;

  doc
    .moveTo(x0, y)
    .lineTo(x0 + pageW, y)
    .strokeColor(COLORS.border)
    .lineWidth(STROKE.table)
    .stroke();
  y += FROM_PAD_Y;

  doc.font(FONTS.bold).fontSize(FONT_SIZES.body).fillColor(COLORS.text);
  const companyLine = `From, ${companyName}`;
  doc.text(companyLine, x0, y, { width: pageW });
  y += doc.heightOfString(companyLine, { width: pageW }) + FROM_LINE_GAP;

  if (from.fromName) {
    doc.font(FONTS.regular).fontSize(FONT_SIZES.body).fillColor(COLORS.text);
    doc.text(from.fromName, x0, y, { width: pageW });
    y += doc.heightOfString(from.fromName, { width: pageW }) + FROM_LINE_GAP;
  }

  if (from.fromTitle) {
    doc.font(FONTS.bold).fontSize(FONT_SIZES.body).fillColor(COLORS.text);
    doc.text(from.fromTitle, x0, y, { width: pageW });
    y += doc.heightOfString(from.fromTitle, { width: pageW }) + FROM_LINE_GAP;
  }

  const contact = [from.fromPhone, from.fromEmail].filter(Boolean).join(" | ");
  if (contact) {
    doc.font(FONTS.regular)
      .fontSize(compact ? FONT_SIZES.body : FONT_SIZES.small)
      .fillColor(COLORS.text);
    doc.text(contact, x0, y, { width: pageW });
    y += doc.heightOfString(contact, { width: pageW });
  }

  return y + FROM_PAD_Y;
}

export function measureQuoteFooterHeight(
  doc: PDFDoc,
  pageW: number,
  leftBankRows: BankDetailRow[],
  rightBankRows: BankDetailRow[],
  pan: string,
  companyName: string,
  from: FromSignOff | null,
  compact = false,
): number {
  const columnCount: 1 | 2 = rightBankRows.length > 0 ? 2 : 1;
  const { colW } = columnLayout(pageW, columnCount);
  const rowCount = Math.max(leftBankRows.length, rightBankRows.length);
  let h = 0;

  if (rowCount > 0) {
    h += SECTION_HEADER_H;
    for (let i = 0; i < rowCount; i++) {
      h += measureDataRowHeight(doc, colW, leftBankRows[i], rightBankRows[i]);
    }
  }

  if (pan) {
    h += (h > 0 ? PAN_GAP : 0) + PAN_ROW_H;
  }

  if (from) {
    h += measureFromBlockHeight(doc, pageW, companyName, from, compact);
  }

  return h;
}

export function paintQuoteFooter(
  doc: PDFDoc,
  y: number,
  pageW: number,
  leftBankRows: BankDetailRow[],
  rightBankRows: BankDetailRow[],
  pan: string,
  companyName: string,
  from: FromSignOff | null,
  redrawPageTop: RedrawPageTop,
  compact = false,
): number {
  const totalH = measureQuoteFooterHeight(
    doc,
    pageW,
    leftBankRows,
    rightBankRows,
    pan,
    companyName,
    from,
    compact,
  );
  // Keep this compact closing block together whenever it fits on a fresh page.
  y = ensureSpace(doc, y, totalH, redrawPageTop);

  const columnCount: 1 | 2 = rightBankRows.length > 0 ? 2 : 1;
  const { colW, col2X } = columnLayout(pageW, columnCount);
  const rowCount = Math.max(leftBankRows.length, rightBankRows.length);
  const x0 = contentLeft();
  const showBank = rowCount > 0;

  if (showBank) {
    paintSectionHeader(
      doc,
      y,
      x0,
      colW,
      QUOTATION_EXPORT_SECTIONS.bankDetails,
      compact,
    );
    if (columnCount === 2) {
      paintSectionHeader(
        doc,
        y,
        col2X,
        colW,
        QUOTATION_EXPORT_SECTIONS.bankDetails,
        compact,
      );
    }
    y += SECTION_HEADER_H;

    for (let i = 0; i < rowCount; i++) {
      const rowH = measureDataRowHeight(doc, colW, leftBankRows[i], rightBankRows[i]);
      if (y + rowH > contentBottom(doc)) {
        doc.addPage();
        y = redrawPageTop();
        paintSectionHeader(
          doc,
          y,
          x0,
          colW,
          QUOTATION_EXPORT_SECTIONS.bankDetails,
          compact,
        );
        if (columnCount === 2) {
          paintSectionHeader(
            doc,
            y,
            col2X,
            colW,
            QUOTATION_EXPORT_SECTIONS.bankDetails,
            compact,
          );
        }
        y += SECTION_HEADER_H;
      }
      paintDataRow(doc, x0, y, rowH, colW, leftBankRows[i], compact);
      if (columnCount === 2) {
        paintDataRow(doc, col2X, y, rowH, colW, rightBankRows[i], compact);
      }
      y += rowH;
    }
  }

  if (pan) {
    if (y + PAN_ROW_H > contentBottom(doc)) {
      doc.addPage();
      y = redrawPageTop();
    } else if (showBank) {
      y += PAN_GAP;
    }
    doc.font(FONTS.bold)
      .fontSize(compact ? FONT_SIZES.body : FONT_SIZES.small)
      .fillColor(COLORS.text);
    doc.text(`${QUOTATION_EXPORT_SECTIONS.companyPan}: ${pan}`, x0, y + 1, {
      width: pageW,
    });
    y += PAN_ROW_H;
  }

  if (from && hasFromSignOff(from)) {
    const fromH = measureFromBlockHeight(doc, pageW, companyName, from);
    if (y + fromH > contentBottom(doc)) {
      doc.addPage();
      y = redrawPageTop();
    }
    y = paintFromBlock(doc, y, pageW, companyName, from, compact);
  }

  doc.fillColor(COLORS.text);
  return y;
}
