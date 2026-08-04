import { COLORS, FONTS, FONT_SIZES, LAYOUT, SPACING } from "../constants/index.mts";
import { drawCardShell } from "../utils/layoutEngine.mts";
import { contentLeft } from "../utils/pagination.mts";
import { drawCardTitle, measureTextLinesHeight } from "./primitives.mts";
import type { PDFDoc, AddressCardData } from "../types.mts";

const PAD = SPACING.cardPadding;

function measureAddressCardHeight(doc: PDFDoc, width: number, lines: string[]): number {
  return measureTextLinesHeight(doc, lines, width - PAD * 2);
}

function paintAddressCard(
  doc: PDFDoc,
  x: number,
  y: number,
  width: number,
  height: number,
  title: string,
  lines: string[],
): void {
  drawCardShell(doc, x, y, width, height);
  let cursor = drawCardTitle(doc, x, y, width, title);
  doc.font(FONTS.regular).fontSize(FONT_SIZES.body).fillColor(COLORS.text);
  for (const line of lines) {
    doc.text(line, x + PAD, cursor, { width: width - PAD * 2, lineGap: 1 });
    cursor += doc.heightOfString(line, { width: width - PAD * 2, lineGap: 1 }) + 2;
  }
}

export function measureAddressCardsHeight(
  doc: PDFDoc,
  pageW: number,
  cards: AddressCardData[],
): number {
  if (cards.length === 0) return 0;

  const perRow = 2;
  const rowCount = Math.ceil(cards.length / perRow);
  const gap = SPACING.cardGap;
  const cardW = (pageW - gap * (perRow - 1)) / perRow;

  const heightsByCard = cards.map((c) => measureAddressCardHeight(doc, cardW, c.lines));
  const rowHeights: number[] = [];
  for (let r = 0; r < rowCount; r++) {
    const slice = heightsByCard.slice(r * perRow, r * perRow + perRow);
    rowHeights.push(Math.max(...slice, LAYOUT.minAddressCardHeight));
  }

  return rowHeights.reduce((s, h) => s + h, 0) + gap * (rowCount - 1);
}

export function paintAddressCards(
  doc: PDFDoc,
  y: number,
  pageW: number,
  cards: AddressCardData[],
): number {
  if (cards.length === 0) return y;

  const x0 = contentLeft();
  const perRow = 2;
  const rowCount = Math.ceil(cards.length / perRow);
  const gap = SPACING.cardGap;
  const cardW = (pageW - gap * (perRow - 1)) / perRow;

  const heightsByCard = cards.map((c) => measureAddressCardHeight(doc, cardW, c.lines));
  const rowHeights: number[] = [];
  for (let r = 0; r < rowCount; r++) {
    const slice = heightsByCard.slice(r * perRow, r * perRow + perRow);
    rowHeights.push(Math.max(...slice, LAYOUT.minAddressCardHeight));
  }

  let rowY = y;
  for (let r = 0; r < rowCount; r++) {
    const rowH = rowHeights[r]!;
    for (let c = 0; c < perRow; c++) {
      const idx = r * perRow + c;
      if (idx >= cards.length) break;
      const card = cards[idx]!;
      paintAddressCard(doc, x0 + c * (cardW + gap), rowY, cardW, rowH, card.title, card.lines);
    }
    rowY += rowH + gap;
  }

  return rowY - gap;
}
