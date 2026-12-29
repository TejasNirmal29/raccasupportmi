import type ExcelJS from "exceljs";
import {
  buildAddressCards,
  buildQuoteMetaCells,
  buildQuotationSellerLines,
  getInvoiceTableHeaders,
  isGstEnabledForQuote,
} from "../../export-dataBuilders.mts";
import {
  buildInvoiceSummaryRows,
  getInvoiceTableCellAlign,
} from "../../export-invoice-summary.mts";
import {
  invoiceColumnKeys,
  quoteColumnVisibility,
  type QuoteColumnVisibility,
} from "../../quote-columns.mts";
import { productDescriptionWithWarranty } from "../../line-item-warranty.mts";
import { lineSkuHsn, DEFAULT_LINE_UOM } from "../../line-item-codes.mts";
import { QUOTATION_EXPORT_SECTIONS } from "../../export-sections.mts";
import {
  formatInrAmountInWords,
  orgSetting,
} from "../../quotation-letter-common.mts";
import {
  buildBankDetailRowsForAccount,
  hasFromSignOff,
  resolveBankAccounts,
} from "../../from-signoff.mts";
import type { IQuotation } from "../../interface.mts";
import type { ExcelPreparedContext } from "../exportContext.mts";
import {
  applyBorder,
  applyRangeBorder,
  cellFont,
  FILL_HEADER,
  FILL_SECTION,
  FILL_STRIPE,
  FILL_TOTAL,
} from "../styles.mts";

const INR_FORMAT = "₹#,##0.##";
const QTY_FORMAT = "#,##0.###";
const PCT_FORMAT = "0.##";

export function safeCellValue(value: string | number): string | number {
  return typeof value === "string" && /^[\t\r\n]*[=+\-@]/.test(value)
    ? `'${value}`
    : value;
}

/** Description keeps any space from dropped optional columns (SKU/HSN, UOM, Disc, GST). */
const DESCRIPTION_WIDTH = 42;
const OPTIONAL_COL_WIDTHS: Record<string, number> = {
  hsn: 12,
  per: 8,
  disc: 10,
  gst: 10,
  purchasePrice: 14,
  purchaseTotalAmount: 18,
  internalNote: 32,
};
const BASE_COL_WIDTHS: Record<string, number> = {
  sl: 8,
  qty: 10,
  rate: 14,
  amount: 14,
};

function columnWidths(vis: QuoteColumnVisibility): number[] {
  const cols = invoiceColumnKeys(vis);
  const dropped = (Object.keys(OPTIONAL_COL_WIDTHS) as string[])
    .filter((k) => !cols.includes(k))
    .reduce((sum, k) => sum + (OPTIONAL_COL_WIDTHS[k] ?? 0), 0);
  return cols.map((k) =>
    k === "description" ? DESCRIPTION_WIDTH + dropped : BASE_COL_WIDTHS[k] ?? 14,
  );
}

function cellNumberFormat(col: string): string | null {
  if (col === "qty") return QTY_FORMAT;
  if (col === "rate" || col === "amount") return INR_FORMAT;
  if (col === "purchasePrice" || col === "purchaseTotalAmount") return INR_FORMAT;
  if (col === "disc" || col === "gst") return PCT_FORMAT;
  return null;
}

function excelColLetter(n: number): string {
  let s = "";
  let x = n;
  while (x > 0) {
    const m = (x - 1) % 26;
    s = String.fromCharCode(65 + m) + s;
    x = Math.floor((x - 1) / 26);
  }
  return s || "A";
}

function writeKv(
  ws: ExcelJS.Worksheet,
  row: number,
  labelCol: number,
  valueCol: number,
  label: string,
  value: string | number,
): void {
  const labelCell = ws.getCell(row, labelCol);
  labelCell.value = safeCellValue(label);
  labelCell.font = cellFont(true, 11, "FF595959");
  labelCell.alignment = { vertical: "middle" };

  const valueCell = ws.getCell(row, valueCol);
  valueCell.value = safeCellValue(value);
  valueCell.font = cellFont(false, 11);
  valueCell.alignment = { vertical: "middle", wrapText: true };
}

function sectionTitle(
  ws: ExcelJS.Worksheet,
  row: number,
  title: string,
  colLast: number,
): void {
  for (let c = 1; c <= colLast; c++) {
    const cell = ws.getCell(row, c);
    cell.fill = FILL_SECTION;
    cell.font = cellFont(true, 11);
    cell.alignment = { vertical: "middle" };
  }
  ws.getCell(row, 1).value = safeCellValue(title);
  ws.getRow(row).height = 20;
}

function renderTitle(
  ws: ExcelJS.Worksheet,
  wb: ExcelJS.Workbook,
  prepared: ExcelPreparedContext,
  colLast: number,
): number {
  ws.getCell(1, 1).value = safeCellValue(`Quotation ${prepared.quotation.quoteNo}`);
  ws.getCell(1, 1).font = cellFont(true, 16);
  ws.mergeCells(1, 1, 1, colLast);

  ws.getCell(2, 1).value = safeCellValue(prepared.organization.name);
  ws.getCell(2, 1).font = cellFont(false, 12, "FF595959");
  ws.mergeCells(2, 1, 2, colLast);

  ws.getRow(1).height = 24;
  ws.getRow(2).height = 18;

  if (prepared.logo) {
    const { buffer, extension, width, height } = prepared.logo;
    const targetH = 44;
    const targetW = Math.max(1, Math.round((width / Math.max(height, 1)) * targetH));
    const imageId = wb.addImage({
      buffer,
      extension,
    } as unknown as ExcelJS.Image);
    ws.addImage(imageId, {
      tl: { col: Math.max(colLast - 4, 0), row: 0 },
      ext: { width: targetW, height: targetH },
    });
  }
  return 3;
}

function renderMetaSection(
  ws: ExcelJS.Worksheet,
  quotation: IQuotation,
  gstEnabled: boolean,
  subject: string,
  colLast: number,
  start: number,
): number {
  let r = start;
  sectionTitle(ws, r, "Quote details", colLast);
  r += 1;

  const meta = buildQuoteMetaCells(quotation, { gstEnabled });
  const detailsStart = r;
  for (let i = 0; i < meta.length; i += 2) {
    const left = meta[i];
    const right = meta[i + 1];
    if (left) writeKv(ws, r, 1, 2, left.label, left.value);
    if (right) writeKv(ws, r, 3, 4, right.label, right.value);
    r += 1;
  }
  if (subject) {
    writeKv(ws, r, 1, 2, "Subject", subject);
    ws.mergeCells(r, 2, r, 4);
    r += 1;
  }
  applyRangeBorder(ws, detailsStart, r - 1, 1, 4);
  return r + 1;
}

function renderSellerSection(
  ws: ExcelJS.Worksheet,
  prepared: ExcelPreparedContext,
  gstEnabled: boolean,
  colLast: number,
  start: number,
): number {
  let r = start;
  sectionTitle(ws, r, "Seller", colLast);
  r += 1;
  const sellerStart = r;
  for (const line of buildQuotationSellerLines(
    prepared.organization,
    prepared.settings,
    gstEnabled,
  )) {
    ws.getCell(r, 1).value = safeCellValue(line);
    ws.getCell(r, 1).font = cellFont(false, 11);
    ws.mergeCells(r, 1, r, 4);
    r += 1;
  }
  applyRangeBorder(ws, sellerStart, r - 1, 1, 4);
  return r + 1;
}

function renderAddressSection(
  ws: ExcelJS.Worksheet,
  prepared: ExcelPreparedContext,
  colLast: number,
  start: number,
): number {
  let r = start;
  sectionTitle(ws, r, "Addresses", colLast);
  r += 1;

  const cards = buildAddressCards(prepared.quotation, prepared.customerLines);
  const bill = cards[0];
  const ship = cards[1];
  const addrHeader = r;

  ws.getCell(r, 1).value = safeCellValue(bill?.title ?? "Billing Address");
  ws.getCell(r, 1).font = cellFont(true, 11);
  ws.getCell(r, 3).value = safeCellValue(ship?.title ?? "Shipping Address");
  ws.getCell(r, 3).font = cellFont(true, 11);
  r += 1;

  const maxLines = Math.max(bill?.lines.length ?? 0, ship?.lines.length ?? 0, 1);
  for (let i = 0; i < maxLines; i++) {
    ws.getCell(r, 1).value = safeCellValue(bill?.lines[i] ?? "");
    ws.getCell(r, 1).font = cellFont(false, 11);
    ws.getCell(r, 1).alignment = { wrapText: true };
    ws.mergeCells(r, 1, r, 2);
    ws.getCell(r, 3).value = safeCellValue(ship?.lines[i] ?? "");
    ws.getCell(r, 3).font = cellFont(false, 11);
    ws.getCell(r, 3).alignment = { wrapText: true };
    ws.mergeCells(r, 3, r, 4);
    r += 1;
  }
  applyRangeBorder(ws, addrHeader, r - 1, 1, 4);
  return r + 1;
}

function renderLineItemsSection(
  ws: ExcelJS.Worksheet,
  quotation: IQuotation,
  colVis: QuoteColumnVisibility,
  colLast: number,
  defaultUom: string,
  start: number,
): { next: number; headerRow: number; dataEnd: number } {
  let r = start;
  sectionTitle(ws, r, "Line items", colLast);
  r += 1;

  const headerRow = r;
  const headers = getInvoiceTableHeaders(colVis).map((h) =>
    h === "Description of Goods" ? "Description" : h,
  );
  const aligns = getInvoiceTableCellAlign(colVis);
  headers.forEach((header, i) => {
    const cell = ws.getCell(r, i + 1);
    cell.value = safeCellValue(header);
    cell.font = cellFont(true, 11, "FFFFFFFF");
    cell.fill = FILL_HEADER;
    cell.alignment = { horizontal: aligns[i], vertical: "middle" };
  });
  applyBorder(ws.getRow(r), 1, colLast);
  ws.getRow(r).height = 22;
  r += 1;

  const cols = invoiceColumnKeys(colVis);
  const dataStart = r;
  let purchaseGrandTotal = 0;
  quotation.lineItems.forEach((item, index) => {
    const row = ws.getRow(r);
    const linePurchaseTotal =
      item.purchasePrice != null &&
      Number.isFinite(Number(item.purchasePrice)) &&
      Number.isFinite(Number(item.quantity))
        ? Number(item.purchasePrice) * Number(item.quantity)
        : "";
    if (typeof linePurchaseTotal === "number") {
      purchaseGrandTotal += linePurchaseTotal;
    }
    const byCol: Record<string, string | number> = {
      sl: index + 1,
      description: productDescriptionWithWarranty(item),
      hsn: lineSkuHsn(item) || "",
      qty: item.quantity,
      per: item.uom?.trim() || defaultUom,
      rate: item.unitPrice,
      disc: item.discountPercent || 0,
      gst: Number(item.gstRate) || 0,
      amount: item.taxableAmount,
      purchasePrice: item.purchasePrice ?? "",
      purchaseTotalAmount: linePurchaseTotal,
      internalNote: item.internalNote?.trim() || "",
    };

    cols.forEach((col, i) => {
      const cell = row.getCell(i + 1);
      cell.value = safeCellValue(byCol[col]);
      cell.font = cellFont(false, 11);
      cell.alignment = {
        horizontal: aligns[i],
        vertical: "top",
        wrapText: col === "description",
      };
      if (index % 2 === 1) cell.fill = FILL_STRIPE;
      const numFmt = cellNumberFormat(col);
      if (numFmt) cell.numFmt = numFmt;
    });
    applyBorder(row, 1, colLast);

    const descLen = String(byCol.description ?? "").length;
    ws.getRow(r).height = Math.max(18, Math.ceil(descLen / 40) * 15);
    r += 1;
  });

  const qAny = quotation as any;
  const buybacks: any[] = Array.isArray(qAny.buybacks) ? qAny.buybacks : [];
  buybacks.forEach((b, bIdx) => {
    const rowIdx = quotation.lineItems.length + bIdx;
    const row = ws.getRow(r);
    const creditAmount = -Math.abs(Number(b.totalCost ?? 0));
    const descParts = [
      `Buyback: ${b.productName || "Item"}`,
      b.remarks?.trim() ? b.remarks.trim() : "",
    ].filter(Boolean);
    const byCol: Record<string, string | number> = {
      sl: rowIdx + 1,
      description: descParts.join(" - "),
      hsn: b.sku?.trim() || "",
      qty: Number(b.quantity ?? 1),
      per: defaultUom,
      rate: "",
      disc: "",
      gst: "",
      amount: creditAmount,
      purchasePrice: "",
      purchaseTotalAmount: "",
      internalNote: "",
    };

    cols.forEach((col, i) => {
      const cell = row.getCell(i + 1);
      cell.value = safeCellValue(byCol[col]);
      cell.font = cellFont(false, 11);
      cell.alignment = {
        horizontal: aligns[i],
        vertical: "top",
        wrapText: col === "description",
      };
      if (rowIdx % 2 === 1) cell.fill = FILL_STRIPE;
      const numFmt = cellNumberFormat(col);
      if (numFmt && typeof byCol[col] === "number") cell.numFmt = numFmt;
    });
    applyBorder(row, 1, colLast);
    const descLen = String(byCol.description ?? "").length;
    ws.getRow(r).height = Math.max(18, Math.ceil(descLen / 40) * 15);
    r += 1;
  });

  const dataEnd = r - 1;
  const appendTotalRow = (label: string, amount: number, valueCol: number) => {
    const labelCol = valueCol > 1 ? valueCol - 1 : 1;
    const resolvedValueCol = valueCol > 1 ? valueCol : 2;
    const rowEndCol = Math.max(colLast, resolvedValueCol);
    const totalRow = ws.getRow(r);
    for (let c = 1; c <= rowEndCol; c++) {
      totalRow.getCell(c).fill = FILL_TOTAL;
    }
    const labelCell = totalRow.getCell(labelCol);
    labelCell.value = label;
    labelCell.font = cellFont(true, 11);
    labelCell.alignment = { horizontal: "right", vertical: "middle" };
    const totalCell = totalRow.getCell(resolvedValueCol);
    totalCell.value = amount;
    totalCell.font = cellFont(true, 11);
    totalCell.alignment = { horizontal: "right", vertical: "middle" };
    totalCell.numFmt = INR_FORMAT;
    applyBorder(totalRow, 1, rowEndCol);
    totalRow.height = 20;
    r += 1;
  };

  const amountColIdx = cols.indexOf("amount") + 1;
  const lastNonPurchaseColIdx = cols.reduce(
    (acc, col, idx) =>
      col !== "purchaseTotalAmount" && col !== "purchasePrice" ? idx + 1 : acc,
    0,
  );
  const grandTotalValueCol =
    amountColIdx > 0
      ? amountColIdx
      : lastNonPurchaseColIdx > 0
        ? lastNonPurchaseColIdx
        : colLast + 1;

  const hasBuybacks =
    Array.isArray((quotation as any).buybacks) &&
    (quotation as any).buybacks.length > 0;
  if (!hasBuybacks) {
    appendTotalRow("Grand Total", Number(quotation.grandTotal ?? 0), grandTotalValueCol);
  }

  const purchaseTotalColIdx = cols.indexOf("purchaseTotalAmount") + 1;
  if (purchaseTotalColIdx > 0) {
    appendTotalRow("Purchase Grand Total", purchaseGrandTotal, purchaseTotalColIdx);
  }

  return { next: r, headerRow, dataEnd };
}

function renderSummarySection(
  ws: ExcelJS.Worksheet,
  quotation: IQuotation,
  gstEnabled: boolean,
  colLast: number,
  start: number,
): number {
  let r = start + 1; // blank spacer row below the line items
  const labelCol = Math.max(colLast - 2, 1);
  const amountCol = colLast;

  for (const summary of buildInvoiceSummaryRows(quotation, gstEnabled)) {
    ws.getCell(r, labelCol).value = safeCellValue(summary.label);
    ws.getCell(r, labelCol).font = cellFont(Boolean(summary.bold), summary.bold ? 12 : 11);
    ws.getCell(r, labelCol).alignment = { horizontal: "right", vertical: "middle" };
    ws.mergeCells(r, labelCol, r, amountCol - 1);
    ws.getCell(r, amountCol).value = summary.amount;
    ws.getCell(r, amountCol).numFmt = INR_FORMAT;
    ws.getCell(r, amountCol).font = cellFont(Boolean(summary.bold), summary.bold ? 12 : 11);
    ws.getCell(r, amountCol).alignment = { horizontal: "right", vertical: "middle" };
    if (summary.bold) {
      for (let c = labelCol; c <= amountCol; c++) ws.getCell(r, c).fill = FILL_TOTAL;
    }
    applyBorder(ws.getRow(r), labelCol, amountCol);
    r += 1;
  }

  const qAny = quotation as any;
  const hasBuybacks = Array.isArray(qAny.buybacks) && qAny.buybacks.length > 0;
  const buybackTotal = hasBuybacks ? Math.abs(Number(qAny.buybackTotal ?? 0)) : 0;
  const grandTotalNum = Number(quotation.grandTotal ?? 0);
  const customerCreditDue = hasBuybacks
    ? Math.max(0, Math.round((buybackTotal - grandTotalNum) * 100) / 100)
    : 0;
  const effectiveWordsAmount =
    customerCreditDue > 0
      ? customerCreditDue
      : hasBuybacks
        ? Math.max(0, Number(qAny.payableAmount ?? Math.max(0, grandTotalNum - buybackTotal)))
        : grandTotalNum;
  const amountWordsLabel =
    customerCreditDue > 0
      ? "Customer Credit / Refund Due (in words):"
      : QUOTATION_EXPORT_SECTIONS.amountInWords;

  r += 1;
  ws.getCell(r, 1).value = safeCellValue(amountWordsLabel);
  ws.getCell(r, 1).font = cellFont(true, 11, "FF595959");
  ws.getCell(r, 2).value = safeCellValue(formatInrAmountInWords(effectiveWordsAmount));
  ws.getCell(r, 2).font = cellFont(false, 11);
  ws.mergeCells(r, 2, r, colLast);
  return r + 2;
}

function renderTermsSection(
  ws: ExcelJS.Worksheet,
  termLines: string[],
  colLast: number,
  start: number,
): number {
  if (termLines.length === 0) return start;
  let r = start;
  sectionTitle(ws, r, QUOTATION_EXPORT_SECTIONS.terms, colLast);
  r += 1;
  for (const line of termLines) {
    ws.getCell(r, 1).value = safeCellValue(line);
    ws.getCell(r, 1).font = cellFont(false, 10);
    ws.getCell(r, 1).alignment = { wrapText: true };
    ws.mergeCells(r, 1, r, colLast);
    r += 1;
  }
  return r + 1;
}

function renderBankSection(
  ws: ExcelJS.Worksheet,
  settings: Record<string, unknown>,
  colLast: number,
  start: number,
): number {
  const accounts = resolveBankAccounts(settings);
  const leftRows = accounts[0] ? buildBankDetailRowsForAccount(accounts[0]) : [];
  const rightRows = accounts[1] ? buildBankDetailRowsForAccount(accounts[1]) : [];
  const twoBanks = rightRows.length > 0;
  if (leftRows.length === 0 && rightRows.length === 0) return start;

  let r = start;
  sectionTitle(ws, r, QUOTATION_EXPORT_SECTIONS.bankDetails, colLast);
  r += 1;
  const bcStart = r;
  const count = Math.max(leftRows.length, rightRows.length);
  for (let i = 0; i < count; i++) {
    const left = leftRows[i];
    const right = rightRows[i];
    if (left) writeKv(ws, r, 1, 2, left.label, left.value);
    if (twoBanks && right) writeKv(ws, r, 3, 4, right.label, right.value);
    r += 1;
  }
  applyRangeBorder(ws, bcStart, r - 1, 1, twoBanks ? 4 : 2);
  return r;
}

function renderPanRow(
  ws: ExcelJS.Worksheet,
  settings: Record<string, unknown>,
  start: number,
): number {
  const pan = orgSetting(settings, "pan");
  if (!pan) return start;
  writeKv(ws, start, 1, 2, QUOTATION_EXPORT_SECTIONS.companyPan, pan);
  return start + 1;
}

function renderFromSignOff(
  ws: ExcelJS.Worksheet,
  quotation: IQuotation,
  organizationName: string,
  colLast: number,
  start: number,
): number {
  const from = {
    fromName: quotation.fromName ?? null,
    fromTitle: quotation.fromTitle ?? null,
    fromPhone: quotation.fromPhone ?? null,
    fromEmail: quotation.fromEmail ?? null,
  };
  if (!hasFromSignOff(from)) return start;

  let r = start + 1; // spacing row
  const companyName = organizationName?.trim() || "Racca Infotech";
  ws.getCell(r, 1).value = `From, ${companyName}`;
  ws.getCell(r, 1).font = cellFont(true, 11);
  ws.mergeCells(r, 1, r, 4);
  r += 1;
  if (from.fromName) {
    ws.getCell(r, 1).value = from.fromName;
    ws.getCell(r, 1).font = cellFont(false, 11);
    ws.mergeCells(r, 1, r, 4);
    r += 1;
  }
  if (from.fromTitle) {
    ws.getCell(r, 1).value = from.fromTitle;
    ws.getCell(r, 1).font = cellFont(true, 11);
    ws.mergeCells(r, 1, r, 4);
    r += 1;
  }
  const contact = [from.fromPhone, from.fromEmail].filter(Boolean).join(" | ");
  if (contact) {
    ws.getCell(r, 1).value = contact;
    ws.getCell(r, 1).font = cellFont(false, 10);
    ws.mergeCells(r, 1, r, 4);
    r += 1;
  }
  return r;
}

/**
 * Native Excel worksheet — columns, number formats, freeze, filters.
 * Looks and behaves like a normal spreadsheet (not a PDF letter).
 */
export function renderExcelSheet(
  wb: ExcelJS.Workbook,
  prepared: ExcelPreparedContext,
): void {
  const ws = wb.addWorksheet("Quotation", {
    properties: { defaultRowHeight: 18, defaultColWidth: 14 },
  });

  const { quotation } = prepared;
  const settings = prepared.settings;
  const colVis = quoteColumnVisibility(quotation, {
    ...settings,
    showPurchasePrice: prepared.context.excelColumns?.showPurchasePrice === true,
    showPurchaseTotalAmount:
      prepared.context.excelColumns?.showPurchaseTotalAmount === true,
    showInternalNote: prepared.context.excelColumns?.showInternalNote === true,
    lineItemColumns: prepared.context.excelColumns?.lineItemColumns,
  });
  const colLast = getInvoiceTableHeaders(colVis).length;
  const defaultUom = prepared.letter.defaultUom || DEFAULT_LINE_UOM;

  const items = renderLineItemsSection(
    ws,
    quotation,
    colVis,
    colLast,
    defaultUom,
    1,
  );

  const hasBuybacks =
    Array.isArray((quotation as any).buybacks) &&
    (quotation as any).buybacks.length > 0;
  const endRow = hasBuybacks
    ? renderSummarySection(
        ws,
        quotation,
        settings.gstEnabled !== false,
        colLast,
        items.next,
      )
    : items.next;

  columnWidths(colVis).forEach((w, i) => {
    ws.getColumn(i + 1).width = w;
  });

  ws.autoFilter = {
    from: { row: items.headerRow, column: 1 },
    to: { row: Math.max(items.dataEnd, items.headerRow), column: colLast },
  };

  // Keep the quotation fully scrollable. The title, metadata, table, totals,
  // terms, and bank details should all move together in Excel.
  ws.views = [{ showGridLines: true, activeCell: "A1" }];

  ws.pageSetup = {
    paperSize: 9,
    orientation: "portrait",
    fitToPage: true,
    fitToWidth: 1,
    fitToHeight: 0,
    margins: { left: 0.3, right: 0.3, top: 0.3, bottom: 0.3, header: 0.2, footer: 0.2 },
    printArea: `A1:${excelColLetter(colLast)}${Math.max(endRow - 1, 1)}`,
    showGridLines: true,
  };
}
