import type ExcelJS from "exceljs";
import {
  buildAddressCards,
  buildQuoteMetaCells,
  buildQuotationSellerLines,
  isGstEnabledForQuote,
} from "../../export-dataBuilders.mts";
import { buildInvoiceSummaryRows } from "../../export-invoice-summary.mts";
import {
  formatInrAmountInWords,
  orgSetting,
} from "../../quotation-letter-common.mts";
import {
  buildBankDetailRowsForAccount,
  hasFromSignOff,
  resolveBankAccounts,
} from "../../from-signoff.mts";
import { productDescriptionWithWarranty } from "../../line-item-warranty.mts";
import { lineSkuHsn, DEFAULT_LINE_UOM } from "../../line-item-codes.mts";
import { QUOTATION_EXPORT_SECTIONS } from "../../export-sections.mts";
import type { ExcelPreparedContext } from "../exportContext.mts";
import {
  applyBorder,
  applyRangeBorder,
  cellFont,
  COL_LAST_GST,
  COL_LAST_NO_GST,
  FILL_HEADER,
  FILL_SECTION,
  FILL_STRIPE,
  FILL_TOTAL,
} from "../styles.mts";

const HEADERS_GST = [
  "Sr.No",
  "Description",
  "SKU / HSN",
  "Qty",
  "Rate",
  "UOM",
  "Disc %",
  "GST %",
  "Amount",
] as const;

const HEADERS_NO_GST = [
  "Sr.No",
  "Description",
  "SKU / HSN",
  "Qty",
  "Rate",
  "UOM",
  "Disc %",
  "Amount",
] as const;

const INR_FORMAT = '₹#,##0.00';
const QTY_FORMAT = "#,##0.###";
const PCT_FORMAT = "0.##";

function writeKv(
  ws: ExcelJS.Worksheet,
  row: number,
  labelCol: number,
  valueCol: number,
  label: string,
  value: string | number,
): void {
  const labelCell = ws.getCell(row, labelCol);
  labelCell.value = label;
  labelCell.font = cellFont(true, 11, "FF595959");
  labelCell.alignment = { vertical: "middle" };

  const valueCell = ws.getCell(row, valueCol);
  valueCell.value = value;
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
  ws.getCell(row, 1).value = title;
  ws.getRow(row).height = 20;
}

/**
 * Native Excel workbook sheet — columns, filters, number formats.
 * Looks and behaves like a normal spreadsheet (not a PDF letter).
 */
export function renderExcelSheet(wb: ExcelJS.Workbook, prepared: ExcelPreparedContext): void {
  const ws = wb.addWorksheet("Quotation", {
    views: [{ showGridLines: true, state: "frozen", ySplit: 1 }],
    properties: { defaultRowHeight: 18, defaultColWidth: 14 },
  });

  const { quotation, organization, settings, letter, termLines, customerLines } =
    prepared;
  const gstEnabled = isGstEnabledForQuote(quotation, settings);
  const colLast = gstEnabled ? COL_LAST_GST : COL_LAST_NO_GST;
  const headers = gstEnabled ? HEADERS_GST : HEADERS_NO_GST;
  const defaultUom = letter.defaultUom || DEFAULT_LINE_UOM;
  let r = 1;

  // Title
  ws.getCell(r, 1).value = `Quotation ${quotation.quoteNo}`;
  ws.getCell(r, 1).font = cellFont(true, 16);
  ws.getCell(r, 3).value = organization.name;
  ws.getCell(r, 3).font = cellFont(false, 12, "FF595959");
  ws.getRow(r).height = 24;
  r += 2;

  // Quote details — label/value pairs (Excel style)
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
  if (letter.subject?.trim()) {
    writeKv(ws, r, 1, 2, "Subject", letter.subject.trim());
    ws.mergeCells(r, 2, r, 4);
    r += 1;
  }
  applyRangeBorder(ws, detailsStart, r - 1, 1, 4);
  r += 1;

  // Seller
  sectionTitle(ws, r, "Seller", colLast);
  r += 1;
  const sellerStart = r;
  for (const line of buildQuotationSellerLines(organization, settings, gstEnabled)) {
    ws.getCell(r, 1).value = line;
    ws.getCell(r, 1).font = cellFont(false, 11);
    ws.mergeCells(r, 1, r, 4);
    r += 1;
  }
  applyRangeBorder(ws, sellerStart, r - 1, 1, 4);
  r += 1;

  // Billing / Shipping as two columns of plain cells
  sectionTitle(ws, r, "Addresses", colLast);
  r += 1;
  const addrCards = buildAddressCards(quotation, customerLines, gstEnabled);
  const bill = addrCards[0];
  const ship = addrCards[1];
  const addrHeader = r;
  ws.getCell(r, 1).value = bill?.title ?? "Billing Address";
  ws.getCell(r, 1).font = cellFont(true, 11);
  ws.getCell(r, 3).value = ship?.title ?? "Shipping Address";
  ws.getCell(r, 3).font = cellFont(true, 11);
  r += 1;
  const maxLines = Math.max(bill?.lines.length ?? 0, ship?.lines.length ?? 0, 1);
  for (let i = 0; i < maxLines; i++) {
    ws.getCell(r, 1).value = bill?.lines[i] ?? "";
    ws.getCell(r, 1).font = cellFont(false, 11);
    ws.getCell(r, 1).alignment = { wrapText: true };
    ws.mergeCells(r, 1, r, 2);
    ws.getCell(r, 3).value = ship?.lines[i] ?? "";
    ws.getCell(r, 3).font = cellFont(false, 11);
    ws.getCell(r, 3).alignment = { wrapText: true };
    ws.mergeCells(r, 3, r, 4);
    r += 1;
  }
  applyRangeBorder(ws, addrHeader, r - 1, 1, 4);
  r += 1;

  // Line items — real Excel table with numbers
  sectionTitle(ws, r, "Line items", colLast);
  r += 1;

  const headerRow = r;
  headers.forEach((header, i) => {
    const cell = ws.getCell(r, i + 1);
    cell.value = header;
    cell.font = cellFont(true, 11, "FFFFFFFF");
    cell.fill = FILL_HEADER;
    cell.alignment = {
      horizontal: i === 1 ? "left" : "center",
      vertical: "middle",
    };
  });
  applyBorder(ws.getRow(r), 1, colLast);
  ws.getRow(r).height = 22;
  r += 1;

  const dataStart = r;
  quotation.lineItems.forEach((item, index) => {
    const row = ws.getRow(r);
    const values: (string | number)[] = [
      index + 1,
      productDescriptionWithWarranty(item),
      lineSkuHsn(item) || "",
      item.quantity,
      item.unitPrice,
      item.uom?.trim() || defaultUom,
      item.discountPercent || 0,
    ];
    if (gstEnabled) values.push(Number(item.gstRate) || 0);
    values.push(item.taxableAmount);

    const amountIdx = values.length - 1;
    const gstIdx = gstEnabled ? amountIdx - 1 : -1;

    values.forEach((val, i) => {
      const cell = row.getCell(i + 1);
      cell.value = val;
      cell.font = cellFont(false, 11);
      cell.alignment = {
        horizontal:
          i === 1
            ? "left"
            : i === 0 || i === 2 || i === 3 || i === 5 || i === gstIdx
              ? "center"
              : "right",
        vertical: "top",
        wrapText: i === 1,
      };
      if (index % 2 === 1) cell.fill = FILL_STRIPE;
      if (i === 3) cell.numFmt = QTY_FORMAT;
      if (i === 4 || i === amountIdx) cell.numFmt = INR_FORMAT;
      if (i === 6 || i === gstIdx) cell.numFmt = PCT_FORMAT;
    });
    applyBorder(row, 1, colLast);
    ws.getRow(r).height = Math.max(18, Math.ceil(String(values[1]).length / 40) * 15);
    r += 1;
  });
  const dataEnd = r - 1;

  // Totals (below line items)
  r += 1;
  const labelCol = gstEnabled ? 7 : 6;
  const amountCol = colLast;
  for (const summary of buildInvoiceSummaryRows(quotation, gstEnabled)) {
    ws.getCell(r, labelCol).value = summary.label;
    ws.getCell(r, labelCol).font = cellFont(Boolean(summary.bold), summary.bold ? 12 : 11);
    ws.getCell(r, labelCol).alignment = { horizontal: "right", vertical: "middle" };
    ws.mergeCells(r, labelCol, r, amountCol - 1);
    ws.getCell(r, amountCol).value = summary.amount;
    ws.getCell(r, amountCol).numFmt = INR_FORMAT;
    ws.getCell(r, amountCol).font = cellFont(Boolean(summary.bold), summary.bold ? 12 : 11);
    ws.getCell(r, amountCol).alignment = { horizontal: "right", vertical: "middle" };
    if (summary.bold) {
      for (let c = labelCol; c <= amountCol; c++) {
        ws.getCell(r, c).fill = FILL_TOTAL;
      }
    }
    applyBorder(ws.getRow(r), labelCol, amountCol);
    r += 1;
  }

  r += 1;
  ws.getCell(r, 1).value = QUOTATION_EXPORT_SECTIONS.amountInWords;
  ws.getCell(r, 1).font = cellFont(true, 11, "FF595959");
  ws.getCell(r, 2).value = formatInrAmountInWords(quotation.grandTotal);
  ws.getCell(r, 2).font = cellFont(false, 11);
  ws.mergeCells(r, 2, r, colLast);
  r += 2;

  // Terms
  if (termLines.length > 0) {
    sectionTitle(ws, r, QUOTATION_EXPORT_SECTIONS.terms, colLast);
    r += 1;
    for (const line of termLines) {
      ws.getCell(r, 1).value = line;
      ws.getCell(r, 1).font = cellFont(false, 10);
      ws.getCell(r, 1).alignment = { wrapText: true };
      ws.mergeCells(r, 1, r, colLast);
      r += 1;
    }
    r += 1;
  }

  // Bank details (1–2 columns) + From sign-off
  const accounts = resolveBankAccounts(settings);
  const leftBankRows = accounts[0] ? buildBankDetailRowsForAccount(accounts[0]) : [];
  const rightBankRows = accounts[1] ? buildBankDetailRowsForAccount(accounts[1]) : [];
  const twoBanks = rightBankRows.length > 0;
  if (leftBankRows.length > 0 || rightBankRows.length > 0) {
    sectionTitle(ws, r, QUOTATION_EXPORT_SECTIONS.bankDetails, colLast);
    r += 1;
    const bcStart = r;
    ws.getCell(r, 1).value = QUOTATION_EXPORT_SECTIONS.bankDetails;
    ws.getCell(r, 1).font = cellFont(true, 11);
    if (twoBanks) {
      ws.getCell(r, 3).value = QUOTATION_EXPORT_SECTIONS.bankDetails;
      ws.getCell(r, 3).font = cellFont(true, 11);
    }
    r += 1;
    const count = Math.max(leftBankRows.length, rightBankRows.length);
    for (let i = 0; i < count; i++) {
      const left = leftBankRows[i];
      const right = rightBankRows[i];
      if (left) writeKv(ws, r, 1, 2, left.label, left.value);
      if (twoBanks && right) writeKv(ws, r, 3, 4, right.label, right.value);
      r += 1;
    }
    applyRangeBorder(ws, bcStart, r - 1, 1, twoBanks ? 4 : 2);
  }

  const pan = orgSetting(settings, "pan");
  if (pan) {
    r += 1;
    writeKv(ws, r, 1, 2, QUOTATION_EXPORT_SECTIONS.companyPan, pan);
    r += 1;
  }

  const from = {
    fromName: quotation.fromName ?? null,
    fromTitle: quotation.fromTitle ?? null,
    fromPhone: quotation.fromPhone ?? null,
    fromEmail: quotation.fromEmail ?? null,
  };
  if (hasFromSignOff(from)) {
    r += 1;
    const companyName = organization.name?.trim() || "Racca Infotech";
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
  }

  // Issue / valid dates also as Excel dates in hidden helper? Skip — meta already has formatted dates.

  // Column widths — spreadsheet friendly
  const widths = gstEnabled
    ? [8, 40, 12, 10, 14, 8, 10, 10, 14]
    : [8, 42, 12, 10, 14, 8, 10, 14];
  widths.forEach((w, i) => {
    ws.getColumn(i + 1).width = w;
  });

  ws.autoFilter = {
    from: { row: headerRow, column: 1 },
    to: { row: Math.max(dataEnd, headerRow), column: colLast },
  };

  ws.views = [
    {
      state: "frozen",
      ySplit: headerRow,
      activeCell: "A1",
      showGridLines: true,
    },
  ];

  ws.pageSetup = {
    paperSize: 9,
    orientation: "portrait",
    fitToPage: true,
    fitToWidth: 1,
    fitToHeight: 0,
    printArea: `A1:${gstEnabled ? "I" : "H"}${Math.max(r, 1)}`,
    showGridLines: true,
  };
}
