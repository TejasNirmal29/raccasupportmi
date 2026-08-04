import {
  formatQuoteDate,
  formatTableNumber,
  orgSetting,
  resolveGstStateName,
} from "./quotation-letter-common.mts";
import {
  buildAddressLinesFromSnapshot,
  quotationToBillingSnapshot,
  quotationToShippingSnapshot,
} from "./quotation-address.mts";
import { extractGstStateCode } from "./gst.mts";
import type { QuotationPdfContext, QuotationLineItemDto } from "./interface.mts";
import { formatQuotationCurrency, pdfCurrencyLabel } from "./export-currency.mts";
import { formatQuotationStatusLabel, QUOTATION_EXPORT_SECTIONS } from "./export-sections.mts";
import { productDescriptionForPdf } from "./line-item-warranty.mts";
import type { AddressCardData } from "./pdf/types.mts";

/** Settings flag for optional GST (default true). */
export function isGstEnabled(settings: Record<string, unknown> | null | undefined): boolean {
  if (!settings) return true;
  return settings.gstEnabled !== false && settings.gstEnabled !== "false";
}

/** Prefer per-quote GST snapshot; fall back to live settings for legacy rows. */
export function isGstEnabledForQuote(
  quotation: { gstEnabled?: boolean | null } | null | undefined,
  settings?: Record<string, unknown> | null,
): boolean {
  if (quotation && typeof quotation.gstEnabled === "boolean") {
    return quotation.gstEnabled;
  }
  return isGstEnabled(settings);
}

function formatPlaceOfSupply(
  quotation: QuotationPdfContext["quotation"],
): string {
  const place =
    quotation.placeOfSupply?.trim() || quotation.billingState?.trim() || "";
  const code = extractGstStateCode(quotation.billingGstNumber);
  if (place && code) return `${place} (${code})`;
  if (place) return place;
  if (code) return `State code ${code}`;
  return "—";
}

export function buildLetterheadFallbackLines(
  organization: QuotationPdfContext["organization"],
  settings: Record<string, unknown>,
): string[] {
  const lines: string[] = [];
  if (organization.name?.trim()) lines.push(organization.name.trim());

  const address = orgSetting(settings, "address");
  const city = orgSetting(settings, "city");
  const pincode = orgSetting(settings, "pincode");
  const locality = [city, pincode].filter(Boolean).join(" ");
  const addressLine = [address, locality].filter(Boolean).join(", ");
  if (addressLine) lines.push(addressLine);

  const gstin = orgSetting(settings, "gstin");
  if (gstin) lines.push(`GST: ${gstin}`);

  return lines;
}

export function buildAddressCards(
  quotation: QuotationPdfContext["quotation"],
  customerLines: string[],
  _gstEnabled = true,
): AddressCardData[] {
  const billingLines = buildAddressLinesFromSnapshot(
    quotationToBillingSnapshot(quotation),
  );
  const shippingLines = buildAddressLinesFromSnapshot(
    quotationToShippingSnapshot(quotation),
  );
  const billing =
    billingLines.length > 0
      ? billingLines
      : customerLines.length > 0
        ? customerLines
        : [quotation.customer.companyName];
  const shipping =
    shippingLines.length > 0
      ? shippingLines
      : billing;

  return [
    { title: QUOTATION_EXPORT_SECTIONS.billingAddress, lines: billing },
    { title: QUOTATION_EXPORT_SECTIONS.shippingAddress, lines: shipping },
  ];
}

/** Full seller address for the quote meta box. */
export function buildQuotationSellerLines(
  organization: QuotationPdfContext["organization"],
  settings: Record<string, unknown>,
): string[] {
  const lines: string[] = [];
  if (organization.name?.trim()) lines.push(organization.name.trim());

  const address = orgSetting(settings, "address");
  if (address) lines.push(address);

  const city = orgSetting(settings, "city");
  const pincode = orgSetting(settings, "pincode");
  const cityLine = [city, pincode].filter(Boolean).join(" - ");
  if (cityLine) lines.push(cityLine);

  if (isGstEnabled(settings)) {
    const stateCode = organization.gstState?.trim() || "";
    const stateName = resolveGstStateName(stateCode, settings);
    if (stateName || stateCode) {
      lines.push(
        `State Name: ${stateName || stateCode}, Code: ${stateCode || stateName}`,
      );
    }
  }

  const gstin = orgSetting(settings, "gstin");
  if (gstin) lines.push(`GSTIN/UIN: ${gstin}`);

  const email = orgSetting(settings, "email");
  if (email) lines.push(`E-Mail: ${email}`);

  const phone = orgSetting(settings, "phone");
  if (phone) lines.push(`Phone: ${phone}`);

  return lines;
}

export type QuoteMetaCell = { label: string; value: string };

export function buildQuoteMetaCells(
  quotation: QuotationPdfContext["quotation"],
  options?: { includeStatus?: boolean; gstEnabled?: boolean },
): QuoteMetaCell[] {
  const gstEnabled = options?.gstEnabled !== false;
  const cells: QuoteMetaCell[] = [
    { label: "Quotation No.", value: quotation.quoteNo },
    { label: "Dated", value: formatQuoteDate(quotation.issueDate) },
    { label: "Valid Until", value: formatQuoteDate(quotation.validUntil) },
  ];

  if (gstEnabled) {
    cells.push({
      label: "Place of Supply",
      value: formatPlaceOfSupply(quotation),
    });
    cells.push({
      label: "Tax Type",
      value: quotation.isInterState
        ? "IGST (inter-state)"
        : "CGST + SGST (intra-state)",
    });
  }

  cells.push({ label: "Currency", value: pdfCurrencyLabel() });

  if (options?.includeStatus) {
    cells.push({
      label: "Status",
      value: formatQuotationStatusLabel(quotation.status),
    });
  }
  return cells;
}

export type BankDetailRow = { label: string; value: string };

const INVOICE_HEADERS_WITH_GST = [
  "Sl",
  "Description of Goods",
  "HSN/SAC",
  "Qty",
  "Rate",
  "per",
  "Disc. %",
  "GST %",
  "Amount",
] as const;

const INVOICE_HEADERS_NO_GST = [
  "Sl",
  "Description of Goods",
  "HSN/SAC",
  "Qty",
  "Rate",
  "per",
  "Disc. %",
  "Amount",
] as const;

/** Same columns as the PDF invoice table (short headers avoid wrap on A4). */
export function getInvoiceTableHeaders(gstEnabled = true): readonly string[] {
  return gstEnabled ? INVOICE_HEADERS_WITH_GST : INVOICE_HEADERS_NO_GST;
}

/** @deprecated Prefer getInvoiceTableHeaders(gstEnabled) */
export const INVOICE_TABLE_HEADERS = INVOICE_HEADERS_WITH_GST;

export function buildInvoiceTableRowValues(
  item: QuotationLineItemDto,
  index: number,
  defaultUom = "NOS",
  maxDetailLines = 4,
  gstEnabled = true,
): string[] {
  const gstRate = Number(item.gstRate) || 0;
  const base = [
    String(index + 1),
    productDescriptionForPdf(item, maxDetailLines),
    item.hsnSac?.trim() || "—",
    formatTableNumber(item.quantity),
    formatQuotationCurrency(item.unitPrice),
    item.uom?.trim() || defaultUom,
    item.discountPercent > 0
      ? `${formatTableNumber(item.discountPercent)}%`
      : "—",
  ];
  if (gstEnabled) {
    base.push(gstRate > 0 ? `${formatTableNumber(gstRate)}%` : "—");
  }
  base.push(formatQuotationCurrency(item.taxableAmount));
  return base;
}
