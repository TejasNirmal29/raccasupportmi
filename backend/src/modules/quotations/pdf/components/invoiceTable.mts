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
import { formatInrAmountInWords } from "../../quotation-letter-common.mts";
import type { QuotationPdfContext } from "../../interface.mts";
import { DEFAULT_LINE_UOM } from "../../line-item-codes.mts";
import {
  COLORS,
  FONTS,
  FONT_SIZES,
  INVOICE_TABLE_COL_RATIO_GST,
  INVOICE_TABLE_COL_RATIO_NO_GST,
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
  maxDetailLines: number;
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
      maxDetailLines: 2,
      lineGap: 0.5,
    };
  }
  if (itemCount >= 8) {
    return {
      bodySize: 8.5,
      headerSize: 8.5,
      pad: 3.5,
      rowMin: 15,
      maxDetailLines: 3,
      lineGap: 0.75,
    };
  }
  return {
    bodySize: FONT_SIZES.body,
    headerSize: FONT_SIZES.tableHeader,
    pad: SPACING.tableCellPadding,
    rowMin: TABLE_ROW_MIN_HEIGHT,
    maxDetailLines: 5,
    lineGap: 1,
  };
}

export type InvoiceTableOptions = {
  /** Override truncated description lines (PO uses a high value so long text wraps). */
  maxDetailLines?: number;
  /** Override the HSN/SKU column header (PO has no SKU). */
  hsnHeader?: string;
  /** Use the stored description as-is (PO lines are free text, not quote title + specs). */
  preserveDescription?: boolean;
};

function tableRowValues(
  item: QuotationPdfContext["quotation"]["lineItems"][number],
  index: number,
  uom: string,
  maxDetailLines: number,
  gstEnabled: boolean,
  options?: InvoiceTableOptions,
) {
  return buildInvoiceTableRowValues(
    item,
    index,
    uom,
    maxDetailLines,
    gstEnabled,
    options?.preserveDescription
      ? item.description?.trim() || "—"
      : undefined,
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
  gstEnabled: boolean,
  options?: InvoiceTableOptions,
): TableCol[] {
  const headers = getInvoiceTableHeaders(gstEnabled).map((text) =>
    text === "SKU / HSN" && options?.hsnHeader ? options.hsnHeader : text,
  );
  const ratios = gstEnabled
    ? INVOICE_TABLE_COL_RATIO_GST
    : INVOICE_TABLE_COL_RATIO_NO_GST;
  const keys = gstEnabled
    ? (["sl", "description", "hsn", "qty", "rate", "per", "disc", "gst", "amount"] as const)
    : (["sl", "description", "hsn", "qty", "rate", "per", "disc", "amount"] as const);
  const aligns = getInvoiceTableCellAlign(gstEnabled);

  return headers.map((text, index) => {
    const key = keys[index] as keyof typeof ratios;
    const align = aligns[index];
    return {
      text,
      width: pageW * ratios[key],
      align: align === "right" || align === "center" ? align : undefined,
    };
  });
}

function valuesToRowCols(cols: TableCol[], values: string[]): TableCol[] {
  return values.map((text, index) => ({
    text,
    width: cols[index]!.width,
    align: cols[index]!.align,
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
    const isDesc = col === cols[1];
    const textY = options.header || !isDesc ? y + pad : y + pad;
    doc.text(col.text || "", x + pad, textY, {
      width: col.width - pad * 2,
      height: Math.max(rowH - pad * 2, fontSize),
      align: col.align ?? "left",
      lineBreak: true,
      lineGap: density.lineGap,
      ellipsis: true,
    });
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
  const lastIdx = cols.length - 1;
  const amountCol = cols[lastIdx]!;
  const descW = cols
    .slice(1, lastIdx)
    .reduce((sum, col) => sum + col.width, 0);
  const x0 = contentLeft();
  const font = bold ? FONTS.bold : FONTS.regular;
  const fontSize = bold ? FONT_SIZES.grandTotal : density.bodySize;
  const rowH = Math.max(density.rowMin, 16);
  const tableW = cols.reduce((s, c) => s + c.width, 0);
  const pad = density.pad;

  if (bold) {
    doc.rect(x0, y, tableW, rowH).fillColor(COLORS.tableHeaderFill).fill();
  }

  doc.rect(x0, y, tableW, rowH).strokeColor(COLORS.border).lineWidth(STROKE.table).stroke();

  let x = x0;
  doc.font(font).fontSize(fontSize).fillColor(COLORS.text);
  doc.rect(x, y, cols[0]!.width, rowH).strokeColor(COLORS.border).lineWidth(STROKE.table).stroke();
  x += cols[0]!.width;

  doc.text(label, x + pad, y + pad, {
    width: descW - pad * 2,
    align: "right",
  });
  doc.rect(x, y, descW, rowH).strokeColor(COLORS.border).lineWidth(STROKE.table).stroke();
  x += descW;

  doc.text(amount, x + pad, y + pad, {
    width: amountCol.width - pad * 2,
    align: "right",
  });
  doc.rect(x, y, amountCol.width, rowH).strokeColor(COLORS.border).lineWidth(STROKE.table).stroke();

  return y + rowH;
}

export function measureInvoiceTableHeight(
  doc: PDFDoc,
  pageW: number,
  quotation: QuotationPdfContext["quotation"],
  defaultUom?: string,
  gstEnabled = true,
  options?: InvoiceTableOptions,
): number {
  const cols = buildCols(pageW, gstEnabled, options);
  const uom = resolveDefaultUom(quotation, defaultUom);
  const density = resolveTableDensity(quotation.lineItems.length);
  const maxDetailLines = options?.maxDetailLines ?? density.maxDetailLines;
  let total = density.rowMin;

  quotation.lineItems.forEach((item, index) => {
    const rowCols = valuesToRowCols(
      cols,
      tableRowValues(item, index, uom, maxDetailLines, gstEnabled, options),
    );
    total += measureRowHeight(doc, rowCols, FONTS.regular, density.bodySize, density);
  });

  total +=
    buildInvoiceSummaryRows(quotation, gstEnabled).length *
    Math.max(density.rowMin, 16);
  return total;
}

export function drawInvoiceTable(
  doc: PDFDoc,
  y: number,
  pageW: number,
  quotation: QuotationPdfContext["quotation"],
  redrawPageTop: RedrawPageTop,
  defaultUom?: string,
  gstEnabled = true,
  options?: InvoiceTableOptions,
): number {
  const cols = buildCols(pageW, gstEnabled, options);
  const uom = resolveDefaultUom(quotation, defaultUom);
  const density = resolveTableDensity(quotation.lineItems.length);
  const maxDetailLines = options?.maxDetailLines ?? density.maxDetailLines;
  const summaries = buildInvoiceSummaryRows(quotation, gstEnabled);
  const summaryBlockH = summaries.length * Math.max(density.rowMin, 16);

  const drawHeader = () => {
    y = drawRow(doc, y, cols, density, {
      header: true,
      fill: COLORS.tableHeaderFill,
    });
  };

  const headerH = measureRowHeight(doc, cols, FONTS.bold, density.headerSize, density);
  const firstItem = quotation.lineItems[0];
  const firstRowH = firstItem
    ? Math.min(
        measureRowHeight(
          doc,
          valuesToRowCols(
            cols,
            tableRowValues(firstItem, 0, uom, maxDetailLines, gstEnabled, options),
          ),
          FONTS.regular,
          density.bodySize,
          density,
        ),
        80,
      )
    : 0;
  // Start in the remaining space whenever the header and first complete row fit.
  y = ensureSpace(doc, y, headerH + firstRowH, redrawPageTop);
  drawHeader();

  quotation.lineItems.forEach((item, index) => {
    const rowCols = valuesToRowCols(
      cols,
      tableRowValues(item, index, uom, maxDetailLines, gstEnabled, options),
    );
    let rowH = measureRowHeight(doc, rowCols, FONTS.regular, density.bodySize, density);
    if (y + rowH > contentBottom(doc)) {
      doc.addPage();
      y = redrawPageTop();
      drawHeader();
    }
    const maxFit = Math.max(contentBottom(doc) - y, density.rowMin);
    rowH = Math.min(rowH, maxFit);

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
    if (y + Math.max(density.rowMin, 16) > contentBottom(doc)) {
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
