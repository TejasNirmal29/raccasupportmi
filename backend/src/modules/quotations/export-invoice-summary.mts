import type { QuotationPdfContext } from "./interface.mts";
import {
  invoiceColumnAligns,
  normalizeColumnVis,
  type QuoteColumnVisibility,
} from "./quote-columns.mts";

export type InvoiceSummaryRow = {
  label: string;
  amount: number;
  bold?: boolean;
};

function round2(value: number): number {
  return Math.round((Number(value) || 0) * 100) / 100;
}

function formatRate(rate: number): string {
  const n = Number(rate) || 0;
  return Number.isInteger(n) ? String(n) : String(round2(n));
}

/** Unique positive GST rates on the quote (for @rate labels). */
function uniqueGstRates(
  quotation: QuotationPdfContext["quotation"],
): number[] {
  const rates = new Set<number>();
  for (const item of quotation.lineItems) {
    const rate = Number(item.gstRate) || 0;
    if (rate > 0) rates.add(rate);
  }
  return [...rates].sort((a, b) => a - b);
}

function labeledTax(
  base: "CGST" | "SGST" | "IGST",
  rates: number[],
  halfRate: boolean,
): string {
  if (rates.length !== 1) return base;
  const rate = halfRate ? round2(rates[0]! / 2) : rates[0]!;
  return `${base} @ ${formatRate(rate)}%`;
}

/**
 * Tax/subtotal rows for PDF + Excel.
 * When gstEnabled is false: discount (if any) + single Total (no tax / no duplicate subtotal).
 * When enabled: destination-based GST — only IGST or CGST+SGST.
 */
function appendBuybackSummaryRows(
  rows: InvoiceSummaryRow[],
  quotation: QuotationPdfContext["quotation"],
): InvoiceSummaryRow[] {
  const qAny = quotation as any;
  if (Array.isArray(qAny.buybacks) && qAny.buybacks.length > 0) {
    const buybackTotal = Math.abs(Number(qAny.buybackTotal ?? 0));
    const grandTotal = Number(quotation.grandTotal ?? 0);
    const payableAmount = Math.max(
      0,
      Number(qAny.payableAmount ?? Math.max(0, grandTotal - buybackTotal)),
    );
    const customerCreditDue = Math.max(0, round2(buybackTotal - grandTotal));

    rows.push({
      label: "Less: Total Buyback Credit",
      amount: -buybackTotal,
    });
    rows.push({
      label: "Net Customer Payable",
      amount: payableAmount,
      bold: true,
    });
    if (customerCreditDue > 0) {
      rows.push({
        label: "Customer Credit / Refund Due",
        amount: customerCreditDue,
        bold: true,
      });
    }
  }
  return rows;
}

export function buildInvoiceSummaryRows(
  quotation: QuotationPdfContext["quotation"],
  gstEnabled = true,
): InvoiceSummaryRow[] {
  if (!gstEnabled) {
    const rows: InvoiceSummaryRow[] = [];
    if (quotation.discountTotal > 0) {
      rows.push({ label: "Subtotal", amount: quotation.subtotal });
      rows.push({ label: "Discount", amount: quotation.discountTotal });
    }
    rows.push({ label: "Total", amount: quotation.grandTotal, bold: true });
    return appendBuybackSummaryRows(rows, quotation);
  }

  const rows: InvoiceSummaryRow[] = [
    { label: "Subtotal", amount: quotation.subtotal },
  ];

  if (quotation.discountTotal > 0) {
    rows.push({ label: "Discount", amount: quotation.discountTotal });
  }

  const taxableAmount = round2(
    Number(quotation.subtotal) - Number(quotation.discountTotal),
  );
  const rates = uniqueGstRates(quotation);
  const hasGst =
    Number(quotation.taxTotal) > 0 ||
    rates.length > 0 ||
    Number(quotation.cgstAmount) > 0 ||
    Number(quotation.sgstAmount) > 0 ||
    Number(quotation.igstAmount) > 0;

  if (hasGst) {
    rows.push({ label: "Taxable Amount", amount: taxableAmount });

    if (quotation.isInterState) {
      rows.push({
        label: labeledTax("IGST", rates, false),
        amount: quotation.igstAmount,
      });
    } else {
      rows.push({
        label: labeledTax("CGST", rates, true),
        amount: quotation.cgstAmount,
      });
      rows.push({
        label: labeledTax("SGST", rates, true),
        amount: quotation.sgstAmount,
      });
    }

    rows.push({ label: "Total Tax", amount: quotation.taxTotal });
  }

  rows.push({ label: "Grand Total", amount: quotation.grandTotal, bold: true });
  return appendBuybackSummaryRows(rows, quotation);
}

/** PDF summary: show the pre-tax amount, one consolidated GST row, and grand total. */
export function buildPdfSummaryRows(
  quotation: QuotationPdfContext["quotation"],
  gstEnabled = true,
): InvoiceSummaryRow[] {
  if (!gstEnabled) return buildInvoiceSummaryRows(quotation, false);

  const rows: InvoiceSummaryRow[] = [
    { label: "Subtotal", amount: quotation.subtotal },
  ];
  if (quotation.discountTotal > 0) {
    rows.push({ label: "Discount", amount: quotation.discountTotal });
  }
  if (Number(quotation.taxTotal) > 0) {
    rows.push({ label: "GST", amount: quotation.taxTotal });
  }
  rows.push({ label: "Grand Total", amount: quotation.grandTotal, bold: true });
  return appendBuybackSummaryRows(rows, quotation);
}

export const INVOICE_TABLE_CELL_ALIGN_GST = [
  "center",
  "left",
  "center",
  "center",
  "right",
  "center",
  "right",
  "center",
  "right",
] as const;

export const INVOICE_TABLE_CELL_ALIGN_NO_GST = [
  "center",
  "left",
  "center",
  "center",
  "right",
  "center",
  "right",
  "right",
] as const;

/** Column text alignment for the invoice table. */
export function getInvoiceTableCellAlign(
  visOrGst: QuoteColumnVisibility | boolean = true,
) {
  return invoiceColumnAligns(normalizeColumnVis(visOrGst));
}

/** @deprecated Prefer getInvoiceTableCellAlign(gstEnabled) */
export const INVOICE_TABLE_CELL_ALIGN = INVOICE_TABLE_CELL_ALIGN_GST;
