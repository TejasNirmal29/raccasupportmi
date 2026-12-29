import {
  buildInvoiceTableRowValues,
  getInvoiceTableHeaders,
} from "../../export-dataBuilders.mts";
import { formatQuotationCurrency } from "../../export-currency.mts";
import {
  buildPdfSummaryRows,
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
import { wrapTextToWidth } from "../utils/wrapText.mts";
import { resolveTableDensity, type TableDensity } from "../table-density.mts";
import type { PDFDoc, RedrawPageTop, TableCol } from "../types.mts";

export type InvoiceTableOptions = {
  /** Override the HSN/SKU column header (PO has no SKU). */
  hsnHeader?: string;
  /** Use the stored description as-is (PO lines are free text, not quote title + specs). */
  preserveDescription?: boolean;
  /** Dense but legible line-item table for the one-page quotation layout. */
  compact?: boolean;
};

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
    const lines = paras.flatMap((p) => wrapTextToWidth(doc, p, width));
    return lines.join("\n") || "—";
  }

  const title = lineItemTitle(item.description);
  const details = lineItemDetailLines(item.description);
  const warranty = formatWarrantyLabel(item.warrantyMonths, item.warrantyNotes);
  const lines = wrapTextToWidth(doc, title || "—", width);
  const packed = [...details];
  if (warranty) packed.push(`Warranty: ${warranty}`);
  if (packed.length) {
    lines.push(...wrapTextToWidth(doc, packed.join(" · "), width));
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

function buybackDescriptionForColumn(
  doc: PDFDoc,
  buyback: { productName?: string | null; remarks?: string | null },
  innerWidth: number,
  density: TableDensity,
): string {
  doc.font(FONTS.regular).fontSize(density.bodySize);
  const width = Math.max(innerWidth, 8);
  const title = `Buyback: ${buyback.productName?.trim() || "—"}`;
  const lines = wrapTextToWidth(doc, title, width);
  const remarks = buyback.remarks?.trim();
  if (remarks) {
    lines.push(...wrapTextToWidth(doc, remarks, width));
  }
  return lines.join("\n") || "—";
}

function buybackRowValues(
  doc: PDFDoc,
  cols: TableCol[],
  buyback: {
    productName?: string | null;
    sku?: string | null;
    quantity?: number | null;
    remarks?: string | null;
    totalCost?: number | null;
  },
  rowIndex: number,
  vis: QuoteColumnVisibility,
  density: TableDensity,
): string[] {
  const descCol =
    cols.find((c) => c.key === "description") ??
    cols.find((c) => c.ellipsis === false) ??
    cols[1];
  const inner = (descCol?.width ?? 80) - density.pad * 2;
  const description = buybackDescriptionForColumn(doc, buyback, inner, density);
  const credit = Math.abs(Number(buyback.totalCost ?? 0));
  const byKey: Record<string, string> = {
    sl: String(rowIndex + 1),
    description,
    hsn: buyback.sku?.trim() || "—",
    qty: String(buyback.quantity ?? 1),
    rate: "—",
    per: "—",
    disc: "—",
    gst: "—",
    amount: `-${formatQuotationCurrency(credit)}`,
    purchasePrice: "—",
    purchaseTotalAmount: "—",
    internalNote: "—",
  };
  return invoiceColumnKeys(vis).map((k) => byKey[k] ?? "");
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
  compact = false,
): number {
  const { tableW, firstW, descW, amountW } = summaryLayout(cols);
  const x0 = contentLeft();
  const font = bold ? FONTS.bold : FONTS.regular;
  const fontSize = bold && !compact ? FONT_SIZES.grandTotal : density.bodySize;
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
  compact = false,
): number {
  const { descW, amountW } = summaryLayout(cols);
  const fontSize = bold && !compact ? FONT_SIZES.grandTotal : density.bodySize;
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
  const buybacks: any[] = Array.isArray((quotation as any).buybacks)
    ? (quotation as any).buybacks
    : [];
  const density = resolveTableDensity(
    quotation.lineItems.length + buybacks.length,
    options?.compact === true,
    {
      bodySize: FONT_SIZES.body,
      headerSize: FONT_SIZES.tableHeader,
      pad: SPACING.tableCellPadding,
      rowMin: TABLE_ROW_MIN_HEIGHT,
      lineGap: 1,
    },
  );
  let total = density.rowMin;

  quotation.lineItems.forEach((item, index) => {
    const rowCols = valuesToRowCols(
      cols,
      tableRowValues(doc, cols, item, index, uom, vis, density, options),
    );
    total += measureRowHeight(doc, rowCols, FONTS.regular, density.bodySize, density);
  });

  buybacks.forEach((buyback, bIndex) => {
    const rowCols = valuesToRowCols(
      cols,
      buybackRowValues(
        doc,
        cols,
        buyback,
        quotation.lineItems.length + bIndex,
        vis,
        density,
      ),
    );
    total += measureRowHeight(doc, rowCols, FONTS.regular, density.bodySize, density);
  });

  const summaries = buildPdfSummaryRows(quotation, vis.gstEnabled);
  total += summaries.reduce(
    (sum, summary) =>
      sum +
        summaryRowHeight(
          doc,
          cols,
          summary.label,
          formatQuotationCurrency(summary.amount),
          density,
          summary.bold,
          options?.compact === true,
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
  const buybacks: any[] = Array.isArray((quotation as any).buybacks)
    ? (quotation as any).buybacks
    : [];
  const density = resolveTableDensity(
    quotation.lineItems.length + buybacks.length,
    options?.compact === true,
    {
      bodySize: FONT_SIZES.body,
      headerSize: FONT_SIZES.tableHeader,
      pad: SPACING.tableCellPadding,
      rowMin: TABLE_ROW_MIN_HEIGHT,
      lineGap: 1,
    },
  );
  const summaries = buildPdfSummaryRows(quotation, vis.gstEnabled);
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
          options?.compact === true,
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

  buybacks.forEach((buyback, bIndex) => {
    const rowIndex = quotation.lineItems.length + bIndex;
    const rowCols = valuesToRowCols(
      cols,
      buybackRowValues(doc, cols, buyback, rowIndex, vis, density),
    );
    const rowH = measureRowHeight(doc, rowCols, FONTS.regular, density.bodySize, density);
    if (y + rowH > contentBottom(doc)) {
      doc.addPage();
      y = redrawPageTop();
      drawHeader();
    }

    y = drawRow(doc, y, rowCols, density, {
      fill: rowIndex % 2 === 1 ? COLORS.tableStripe : COLORS.white,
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
      options?.compact === true,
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
      options?.compact === true,
    );
  }

  return y;
}

export function measureAmountInWordsHeight(
  doc: PDFDoc,
  pageW: number,
  grandTotal: number,
  compact = false,
): number {
  const words = formatInrAmountInWords(grandTotal);
  doc.font(FONTS.regular).fontSize(FONT_SIZES.body);
  return doc.heightOfString(words, { width: pageW, lineGap: compact ? 0.5 : 1 }) + (compact ? 14 : 18);
}

export function paintAmountInWords(
  doc: PDFDoc,
  y: number,
  pageW: number,
  grandTotal: number,
  compact = false,
  label: string = QUOTATION_EXPORT_SECTIONS.amountInWords,
): number {
  const x0 = contentLeft();
  const words = formatInrAmountInWords(grandTotal);
  doc.font(FONTS.bold).fontSize(compact ? FONT_SIZES.body : FONT_SIZES.small).fillColor(COLORS.text);
  doc.text(label, x0, y, { width: pageW });
  y += 11;
  const lineGap = compact ? 0.5 : 1;
  const fontSize = FONT_SIZES.body;
  doc.font(FONTS.regular).fontSize(fontSize).fillColor(COLORS.text);
  doc.text(words, x0, y, { width: pageW, lineGap });
  return y + doc.heightOfString(words, { width: pageW, lineGap });
}
