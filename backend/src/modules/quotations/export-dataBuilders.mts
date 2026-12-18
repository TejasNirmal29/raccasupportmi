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
import { DEFAULT_LINE_UOM, lineSkuHsn } from "./line-item-codes.mts";
import type { AddressCardData } from "./pdf/types.mts";
import { isGstEnabled } from "./gst-enabled.mts";
import { resolveQuotationSellerContact } from "./seller-contact.mts";
import {
  invoiceColumnKeys,
  normalizeColumnVis,
  type QuoteColumnVisibility,
} from "./quote-columns.mts";

export { isGstEnabled, isGstEnabledForQuote } from "./gst-enabled.mts";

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
  includeCompanyAddress = true,
): string[] {
  const lines: string[] = [];
  if (organization.name?.trim()) lines.push(organization.name.trim());

  if (includeCompanyAddress) {
    const address = orgSetting(settings, "address");
    const city = orgSetting(settings, "city");
    const pincode = orgSetting(settings, "pincode");
    const locality = [city, pincode].filter(Boolean).join(" ");
    const addressLine = [address, locality].filter(Boolean).join(", ");
    if (addressLine) lines.push(addressLine);
  }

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
  gstEnabled = isGstEnabled(settings),
  signOff?: { email?: string | null; phone?: string | null },
): string[] {
  const lines: string[] = [];
  if (organization.name?.trim()) lines.push(organization.name.trim());

  const address = orgSetting(settings, "address");
  if (address) lines.push(address);

  const city = orgSetting(settings, "city");
  const pincode = orgSetting(settings, "pincode");
  const cityLine = [city, pincode].filter(Boolean).join(" - ");
  if (cityLine) lines.push(cityLine);

  if (gstEnabled) {
    const stateCode = organization.gstState?.trim() || "";
    const stateName = resolveGstStateName(stateCode, settings);
    if (stateName) lines.push(`State Name: ${stateName}`);
  }

  const gstin = orgSetting(settings, "gstin");
  if (gstin) lines.push(`GSTIN/UIN: ${gstin}`);

  const contact = resolveQuotationSellerContact(settings, signOff);
  if (contact.email) lines.push(`E-Mail: ${contact.email}`);
  if (contact.phone) lines.push(`Phone: ${contact.phone}`);

  return lines;
}

export type QuoteMetaCell = { label: string; value: string };

export function buildQuoteMetaCells(
  quotation: QuotationPdfContext["quotation"],
  options?: {
    includeStatus?: boolean;
    gstEnabled?: boolean;
    includeTaxType?: boolean;
    includeCurrency?: boolean;
    includePlaceOfSupply?: boolean;
  },
): QuoteMetaCell[] {
  const gstEnabled = options?.gstEnabled !== false;
  const cells: QuoteMetaCell[] = [
    { label: "Quotation No.", value: quotation.quoteNo },
    { label: "Dated", value: formatQuoteDate(quotation.issueDate) },
    { label: "Valid Until", value: formatQuoteDate(quotation.validUntil) },
  ];

  if (gstEnabled || options?.includePlaceOfSupply) {
    cells.push({
      label: "Place of Supply",
      value: formatPlaceOfSupply(quotation),
    });
    if (gstEnabled && options?.includeTaxType !== false) {
      cells.push({
        label: "Tax Type",
        value: "As per the government",
      });
    }
  }

  if (options?.includeCurrency !== false) {
    cells.push({ label: "Currency", value: pdfCurrencyLabel() });
  }

  if (options?.includeStatus) {
    cells.push({
      label: "Status",
      value: formatQuotationStatusLabel(quotation.status),
    });
  }
  return cells;
}

/** Compact buyer block used only in the one-page Quotation PDF. */
export function buildQuotationCustomerAddressLines(
  quotation: QuotationPdfContext["quotation"],
): string[] {
  const billing = quotationToBillingSnapshot(quotation);
  const companyName = billing.companyName.trim();
  const cityState = [billing.city, billing.state]
    .map((part) => part?.trim())
    .filter(Boolean)
    .join(", ");
  const locality = [cityState, billing.pincode?.trim()]
    .filter(Boolean)
    .join(cityState && billing.pincode?.trim() ? " - " : "");

  return [companyName, locality].filter(Boolean);
}

export type BankDetailRow = { label: string; value: string };

const HEADER_BY_KEY: Record<string, string> = {
  sl: "Sr.No",
  description: "Description of Goods",
  hsn: "SKU / HSN",
  qty: "Qty",
  rate: "Rate",
  per: "UOM",
  disc: "Disc. %",
  gst: "GST %",
  amount: "Amount",
  purchasePrice: "Purchase Price",
  purchaseTotalAmount: "Purchase Total Amount",
  internalNote: "Internal Notes",
};

/** Same columns as the PDF invoice table (short headers avoid wrap on A4). */
export function getInvoiceTableHeaders(
  visOrGst: QuoteColumnVisibility | boolean = true,
): string[] {
  const vis = normalizeColumnVis(visOrGst);
  return invoiceColumnKeys(vis).map((k) => HEADER_BY_KEY[k] ?? k);
}

/** @deprecated Prefer getInvoiceTableHeaders(vis) */
export const INVOICE_TABLE_HEADERS = getInvoiceTableHeaders(true);

export function buildInvoiceTableRowValues(
  item: QuotationLineItemDto,
  index: number,
  defaultUom = DEFAULT_LINE_UOM,
  maxDetailLines?: number,
  visOrGst: QuoteColumnVisibility | boolean = true,
  descriptionOverride?: string,
): string[] {
  const vis = normalizeColumnVis(visOrGst);
  const gstRate = Number(item.gstRate) || 0;
  const byKey: Record<string, string> = {
    sl: String(index + 1),
    description:
      descriptionOverride ?? productDescriptionForPdf(item, maxDetailLines),
    hsn: lineSkuHsn(item) || "—",
    qty: formatTableNumber(item.quantity),
    rate: formatQuotationCurrency(item.unitPrice),
    per: item.uom?.trim() || defaultUom,
    disc:
      item.discountPercent > 0
        ? `${formatTableNumber(item.discountPercent)}%`
        : "—",
    gst: gstRate > 0 ? `${formatTableNumber(gstRate)}%` : "—",
    amount: formatQuotationCurrency(item.taxableAmount),
    purchasePrice:
      item.purchasePrice == null ? "—" : formatQuotationCurrency(item.purchasePrice),
    purchaseTotalAmount:
      item.purchasePrice == null
        ? "—"
        : formatQuotationCurrency(Number(item.purchasePrice) * Number(item.quantity)),
    internalNote: item.internalNote?.trim() || "—",
  };
  return invoiceColumnKeys(vis).map((k) => byKey[k] ?? "");
}
