import {
  buildInvoiceTableRowValues,
  getInvoiceTableHeaders,
} from "../../export-dataBuilders.mts";
import { formatQuotationCurrency } from "../../export-currency.mts";
import {
  buildInvoiceSummaryRows,
  getInvoiceTableCellAlign,
} from "../../export-invoice-summary.mts";
import { QUOTATION_EXPORT_SECTIONS } from "../../export-sections.mts";
import {
  formatInrAmountInWords,
  lineItemDetailLines,
  lineItemTitle,
} from "../../quotation-letter-common.mts";
import type { QuotationPdfContext } from "../../interface.mts";
import { DEFAULT_LINE_UOM } from "../../line-item-codes.mts";
import { formatWarrantyLabel } from "../../line-item-warranty.mts";
import {
  invoiceColumnKeys,
  invoiceTableColRatios,
  normalizeColumnVis,
  type QuoteColumnVisibility,
} from "../../quote-columns.mts";
import {
  COLORS,
  FONTS,
  FONT_SIZES,
  SPACING,
  STROKE,
  TABLE_ROW_MIN_HEIGHT,
} from "../constants/index.mts";
import { contentBottom, contentLeft, ensureSpace } from "../utils/pagination.mts";
import type { PDFDoc, RedrawPageTop, TableCol } from "../types.mts";

type TableDensity = {
  bodySize: number;
  headerSize: number;
  pad: number;
  rowMin: number;
  lineGap: number;
};

/** Denser table for large quotes so more items fit cleanly per page. */
function resolveTableDensity(itemCount: number): TableDensity {
  if (itemCount >= 15) {
    return {
      bodySize: 8,
      headerSize: 8,
      pad: 3,
      rowMin: 14,
      lineGap: 0.5,
    };
  }
  if (itemCount >= 8) {
    return {
      bodySize: 8.5,
      headerSize: 8.5,
      pad: 3.5,
      rowMin: 15,
      lineGap: 0.75,
    };
  }
  return {
    bodySize: FONT_SIZES.body,
    headerSize: FONT_SIZES.tableHeader,
    pad: SPACING.tableCellPadding,
    rowMin: TABLE_ROW_MIN_HEIGHT,
    lineGap: 1,
  };
}

export type InvoiceTableOptions = {
  /** Override the HSN/SKU column header (PO has no SKU). */
  hsnHeader?: string;
  /** Use the stored description as-is (PO lines are free text, not quote title + specs). */
  preserveDescription?: boolean;
};

function wrapToWidth(doc: PDFDoc, text: string, width: number): string[] {
  const words = text.replace(/\s+/g, " ").trim().split(" ").filter(Boolean);
  if (words.length === 0) return [];
  const lines: string[] = [];
  let current = "";
  const fits = (s: string) => doc.widthOfString(s) <= width;
  for (const word of words) {
    const next = current ? `${current} ${word}` : word;
    if (fits(next)) {
      current = next;
      continue;
    }
    if (current) lines.push(current);
    if (fits(word)) {
      current = word;
      continue;
    }
    let chunk = "";
    for (const ch of word) {
      const tryChunk = chunk + ch;
      if (chunk && !fits(tryChunk)) {
        lines.push(chunk);
        chunk = ch;
      } else {
        chunk = tryChunk;
      }
    }
    current = chunk;
  }
  if (current) lines.push(current);
  return lines;
}

/** Title on its own wrapped lines; specs fill the rest of Description of Goods. */
function descriptionForColumn(
  doc: PDFDoc,
  item: QuotationPdfContext["quotation"]["lineItems"][number],
  innerWidth: number,
  density: TableDensity,
  preserveDescription?: boolean,
): string {
  doc.font(FONTS.regular).fontSize(density.bodySize);
  const width = Math.max(innerWidth, 8);

  if (preserveDescription) {
    const paras = (item.description ?? "")
      .split(/\r?\n/)
      .map((p) => p.trim())
      .filter(Boolean);
    const lines = paras.flatMap((p) => wrapToWidth(doc, p, width));
    return lines.join("\n") || "—";
  }

  const title = lineItemTitle(item.description);
  const details = lineItemDetailLines(item.description);
  const warranty = formatWarrantyLabel(item.warrantyMonths, item.warrantyNotes);
  const lines = wrapToWidth(doc, title || "—", width);
  const packed = [...details];
  if (warranty) packed.push(`Warranty: ${warranty}`);
  if (packed.length) {
    lines.push(...wrapToWidth(doc, packed.join(" · "), width));
  }
  return lines.join("\n") || "—";
}

function tableRowValues(
  doc: PDFDoc,
  cols: TableCol[],
  item: QuotationPdfContext["quotation"]["lineItems"][number],
  index: number,
  uom: string,
  vis: QuoteColumnVisibility,
  density: TableDensity,
  options?: InvoiceTableOptions,
) {
  const descCol =
    cols.find((c) => c.key === "description") ??
    cols.find((c) => c.ellipsis === false) ??
    cols[1];
  const inner = (descCol?.width ?? 80) - density.pad * 2;
  const description = descriptionForColumn(
    doc,
    item,
    inner,
    density,
    options?.preserveDescription,
  );
  return buildInvoiceTableRowValues(
    item,
    index,
    uom,
    undefined,
    vis,
    description,
  );
}

function resolveDefaultUom(
  quotation: QuotationPdfContext["quotation"],
  defaultUom?: string,
): string {
  if (defaultUom?.trim()) return defaultUom.trim();
  const fromItem = quotation.lineItems.find((li) => li.uom?.trim())?.uom?.trim();
  return fromItem || DEFAULT_LINE_UOM;
}

function buildCols(
  pageW: number,
  visOrGst: QuoteColumnVisibility | boolean,
  options?: InvoiceTableOptions,
): TableCol[] {
  const vis = normalizeColumnVis(visOrGst);
  const headers = getInvoiceTableHeaders(vis).map((text) =>
    text === "SKU / HSN" && options?.hsnHeader ? options.hsnHeader : text,
  );
  const ratios = invoiceTableColRatios(vis);
  const keys = invoiceColumnKeys(vis);
  const aligns = getInvoiceTableCellAlign(vis);
  return keys.map((key, i) => {
    const align = aligns[i];
    return {
      key,
      text: headers[i] ?? "",
      width: pageW * (ratios[key] ?? 0),
      align: align === "right" || align === "center" ? align : undefined,
      ellipsis: key !== "description",
    };
  });
}

function valuesToRowCols(cols: TableCol[], values: string[]): TableCol[] {
  return values.map((text, index) => ({
    text,
    width: cols[index]!.width,
    align: cols[index]!.align,
    ellipsis: cols[index]!.ellipsis,
    key: cols[index]!.key,
  }));
}

function measureRowHeight(
  doc: PDFDoc,
  cols: TableCol[],
  font: string,
  fontSize: number,
  density: TableDensity,
): number {
  doc.font(font).fontSize(fontSize);
  let maxH = density.rowMin;
  for (const col of cols) {
    const textH = doc.heightOfString(col.text || "—", {
      width: col.width - density.pad * 2,
      align: col.align ?? "left",
      lineGap: density.lineGap,
    });
    maxH = Math.max(maxH, textH + density.pad * 2);
  }
  return maxH;
}

function drawRow(
  doc: PDFDoc,
  y: number,
  cols: TableCol[],
  density: TableDensity,
  options: {
    header?: boolean;
    bold?: boolean;
    fill?: string;
    rowH?: number;
  } = {},
): number {
  const x0 = contentLeft();
  const font = options.header || options.bold ? FONTS.bold : FONTS.regular;
  const fontSize = options.header ? density.headerSize : density.bodySize;
  const rowH =
    options.rowH ?? measureRowHeight(doc, cols, font, fontSize, density);
  const tableW = cols.reduce((s, c) => s + c.width, 0);
  const pad = density.pad;

  if (options.fill) {
    doc.rect(x0, y, tableW, rowH).fillColor(options.fill).fill();
  }

  let x = x0;
  doc.font(font).fontSize(fontSize).fillColor(COLORS.text);
  for (const col of cols) {
    const clip = col.ellipsis !== false;
    const textOpts = {
      width: col.width - pad * 2,
      align: col.align ?? "left",
      lineBreak: true as const,
      lineGap: density.lineGap,
    };
    if (clip) {
      doc.text(col.text || "", x + pad, y + pad, {
        ...textOpts,
        height: Math.max(rowH - pad * 2, fontSize),
        ellipsis: true,
      });
    } else {
      doc.text(col.text || "", x + pad, y + pad, textOpts);
    }
    doc.rect(x, y, col.width, rowH).strokeColor(COLORS.border).lineWidth(STROKE.table).stroke();
    x += col.width;
  }
  doc.fillColor(COLORS.text);
  return y + rowH;
}

function summaryRow(
  doc: PDFDoc,
  y: number,
  cols: TableCol[],
  label: string,
  amount: string,
  density: TableDensity,
  bold = false,
): number {
  const { tableW, firstW, descW, amountW } = summaryLayout(cols);
  const x0 = contentLeft();
  const font = bold ? FONTS.bold : FONTS.regular;
  const fontSize = bold ? FONT_SIZES.grandTotal : density.bodySize;
  const pad = density.pad;
  doc.font(font).fontSize(fontSize);
  const labelH = doc.heightOfString(label, {
    width: Math.max(descW - pad * 2, 8),
    align: "right",
    lineGap: density.lineGap,
  });
  const amountH = doc.heightOfString(amount, {
    width: Math.max(amountW - pad * 2, 8),
    align: "right",
    lineGap: density.lineGap,
  });
  const rowH = Math.max(density.rowMin, Math.max(labelH, amountH) + pad * 2);

  if (bold) {
    doc.rect(x0, y, tableW, rowH).fillColor(COLORS.tableHeaderFill).fill();
  }

  doc.rect(x0, y, tableW, rowH).strokeColor(COLORS.border).lineWidth(STROKE.table).stroke();

  let x = x0;
  doc.font(font).fontSize(fontSize).fillColor(COLORS.text);
  doc.rect(x, y, firstW, rowH).strokeColor(COLORS.border).lineWidth(STROKE.table).stroke();
  x += firstW;

  doc.text(label, x + pad, y + pad, {
    width: descW - pad * 2,
    align: "right",
  });
  doc.rect(x, y, descW, rowH).strokeColor(COLORS.border).lineWidth(STROKE.table).stroke();
  x += descW;

  doc.text(amount, x + pad, y + pad, {
    width: amountW - pad * 2,
    align: "right",
  });
  doc.rect(x, y, amountW, rowH).strokeColor(COLORS.border).lineWidth(STROKE.table).stroke();

  return y + rowH;
}

function summaryLayout(cols: TableCol[]): {
  tableW: number;
  firstW: number;
  descW: number;
  amountW: number;
} {
  const tableW = cols.reduce((sum, col) => sum + col.width, 0);
  const firstW = cols[0]?.width ?? 0;
  const lastW = cols[cols.length - 1]?.width ?? 0;
  const hasDedicatedAmountColumn = cols.some(
    (col) => col.key === "rate" || col.key === "amount",
  );
  const amountW = hasDedicatedAmountColumn
    ? lastW
    : Math.max(lastW, tableW * 0.24);
  return {
    tableW,
    firstW,
    amountW,
    descW: Math.max(tableW - firstW - amountW, 8),
  };
}

function summaryRowHeight(
  doc: PDFDoc,
  cols: TableCol[],
  label: string,
  amount: string,
  density: TableDensity,
  bold = false,
): number {
  const { descW, amountW } = summaryLayout(cols);
  const fontSize = bold ? FONT_SIZES.grandTotal : density.bodySize;
  doc.font(bold ? FONTS.bold : FONTS.regular).fontSize(fontSize);
  const labelH = doc.heightOfString(label, {
    width: Math.max(descW - density.pad * 2, 8),
    align: "right",
    lineGap: density.lineGap,
  });
  const amountH = doc.heightOfString(amount, {
    width: Math.max(amountW - density.pad * 2, 8),
    align: "right",
    lineGap: density.lineGap,
  });
  return Math.max(density.rowMin, Math.max(labelH, amountH) + density.pad * 2);
}

export function measureInvoiceTableHeight(
  doc: PDFDoc,
  pageW: number,
  quotation: QuotationPdfContext["quotation"],
  defaultUom?: string,
  visOrGst: QuoteColumnVisibility | boolean = true,
  options?: InvoiceTableOptions,
): number {
  const vis = normalizeColumnVis(visOrGst);
  const cols = buildCols(pageW, vis, options);
  const uom = resolveDefaultUom(quotation, defaultUom);
  const density = resolveTableDensity(quotation.lineItems.length);
  let total = density.rowMin;

  quotation.lineItems.forEach((item, index) => {
    const rowCols = valuesToRowCols(
      cols,
      tableRowValues(doc, cols, item, index, uom, vis, density, options),
    );
    total += measureRowHeight(doc, rowCols, FONTS.regular, density.bodySize, density);
  });

  total += buildInvoiceSummaryRows(quotation, vis.gstEnabled).reduce(
    (sum, summary) =>
      sum +
        summaryRowHeight(
          doc,
          cols,
          summary.label,
          formatQuotationCurrency(summary.amount),
          density,
          summary.bold,
        ),
    0,
  );
  return total;
}

export function drawInvoiceTable(
  doc: PDFDoc,
  y: number,
  pageW: number,
  quotation: QuotationPdfContext["quotation"],
  redrawPageTop: RedrawPageTop,
  defaultUom?: string,
  visOrGst: QuoteColumnVisibility | boolean = true,
  options?: InvoiceTableOptions,
): number {
  const vis = normalizeColumnVis(visOrGst);
  const cols = buildCols(pageW, vis, options);
  const uom = resolveDefaultUom(quotation, defaultUom);
  const density = resolveTableDensity(quotation.lineItems.length);
  const summaries = buildInvoiceSummaryRows(quotation, vis.gstEnabled);
  const summaryBlockH = summaries.reduce(
    (sum, summary) =>
      sum +
        summaryRowHeight(
          doc,
          cols,
          summary.label,
          formatQuotationCurrency(summary.amount),
          density,
          summary.bold,
        ),
    0,
  );

  const drawHeader = () => {
    y = drawRow(doc, y, cols, density, {
      header: true,
      fill: COLORS.tableHeaderFill,
    });
  };

  const headerH = measureRowHeight(doc, cols, FONTS.bold, density.headerSize, density);
  const firstItem = quotation.lineItems[0];
  const firstRowH = firstItem
    ? measureRowHeight(
        doc,
        valuesToRowCols(
          cols,
          tableRowValues(doc, cols, firstItem, 0, uom, vis, density, options),
        ),
        FONTS.regular,
        density.bodySize,
        density,
      )
    : 0;
  y = ensureSpace(doc, y, headerH + Math.min(firstRowH, 80), redrawPageTop);
  drawHeader();

  quotation.lineItems.forEach((item, index) => {
    const rowCols = valuesToRowCols(
      cols,
      tableRowValues(doc, cols, item, index, uom, vis, density, options),
    );
    const rowH = measureRowHeight(doc, rowCols, FONTS.regular, density.bodySize, density);
    if (y + rowH > contentBottom(doc)) {
      doc.addPage();
      y = redrawPageTop();
      drawHeader();
    }

    y = drawRow(doc, y, rowCols, density, {
      fill: index % 2 === 1 ? COLORS.tableStripe : COLORS.white,
      rowH,
    });
  });

  if (y + summaryBlockH > contentBottom(doc)) {
    doc.addPage();
    y = redrawPageTop();
  }

  for (const summary of summaries) {
    const rowH = summaryRowHeight(
      doc,
      cols,
      summary.label,
      formatQuotationCurrency(summary.amount),
      density,
      summary.bold,
    );
    if (y + rowH > contentBottom(doc)) {
      doc.addPage();
      y = redrawPageTop();
    }
    y = summaryRow(
      doc,
      y,
      cols,
      summary.label,
      formatQuotationCurrency(summary.amount),
      density,
      summary.bold,
    );
  }

  return y;
}

export function measureAmountInWordsHeight(
  doc: PDFDoc,
  pageW: number,
  grandTotal: number,
): number {
  const words = formatInrAmountInWords(grandTotal);
  doc.font(FONTS.regular).fontSize(FONT_SIZES.body);
  return doc.heightOfString(words, { width: pageW, lineGap: 1 }) + 18;
}

export function paintAmountInWords(
  doc: PDFDoc,
  y: number,
  pageW: number,
  grandTotal: number,
): number {
  const x0 = contentLeft();
  const words = formatInrAmountInWords(grandTotal);
  doc.font(FONTS.bold).fontSize(FONT_SIZES.small).fillColor(COLORS.text);
  doc.text(QUOTATION_EXPORT_SECTIONS.amountInWords, x0, y, { width: pageW });
  y += 11;
  doc.font(FONTS.regular).fontSize(FONT_SIZES.body).fillColor(COLORS.text);
  doc.text(words, x0, y, { width: pageW, lineGap: 1 });
  return y + doc.heightOfString(words, { width: pageW, lineGap: 1 });
}
