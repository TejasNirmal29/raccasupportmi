import { resolveCompanyStateFromGstCode } from "./gst-state-codes.mts";

export interface QuotationLineItemInput {
  lineType?: "PRODUCT" | "CONFIG";
  description: string;
  sku?: string | null;
  uom?: string | null;
  hsnSac?: string | null;
  quantity: number;
  unitPrice: number;
  /** Internal cost — not used in GST totals; carried through for persistence. */
  purchasePrice?: number | null;
  discountPercent?: number;
  gstRate: number;
  warrantyMonths?: number | null;
  warrantyNotes?: string | null;
  /** Internal note — not on PDF; carried through for persistence. */
  internalNote?: string | null;
  productId?: string | null;
}

export interface ComputedLineItem extends QuotationLineItemInput {
  sortOrder: number;
  taxableAmount: number;
  cgst: number;
  sgst: number;
  igst: number;
  lineTotal: number;
}

export interface QuotationTotals {
  subtotal: number;
  discountTotal: number;
  cgstAmount: number;
  sgstAmount: number;
  igstAmount: number;
  taxTotal: number;
  grandTotal: number;
  isInterState: boolean;
  placeOfSupply: string | null;
  lineItems: ComputedLineItem[];
}

function round2(value: number): number {
  return Math.round((Number(value) || 0) * 100) / 100;
}

/** Normalize state labels for comparison (spaces, punctuation, case). */
export function normalizeStateLabel(value?: string | null): string {
  return String(value ?? "")
    .trim()
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function stateLabelMatches(value?: string | null, stateName?: string | null): boolean {
  const normalizedValue = normalizeStateLabel(value);
  const normalizedName = normalizeStateLabel(stateName);
  return Boolean(
    normalizedValue &&
      normalizedName &&
      (normalizedValue === normalizedName || normalizedValue.endsWith(` ${normalizedName}`)),
  );
}

export function extractGstStateCode(gstNumber?: string | null): string | null {
  if (!gstNumber || gstNumber.length < 2) return null;
  const code = gstNumber.trim().slice(0, 2).toUpperCase();
  return /^\d{2}$/.test(code) ? code : null;
}

/**
 * Resolve interstate supply.
 * Place of supply is authoritative for GST classification. The recipient GSTIN
 * is only a fallback when place of supply is unavailable.
 *
 * companyGstState is always a 2-digit GST code (e.g. "27").
 */
export function resolveIsInterState(
  companyGstState: string | null | undefined,
  customerGstNumber?: string | null,
  placeOfSupply?: string | null,
): boolean {
  const companyState = companyGstState?.trim() || null;
  if (!companyState) return false;

  const place = placeOfSupply?.trim();
  if (place) {
    if (/^\d{2}$/.test(place)) return companyState !== place;
    const companyName = resolveCompanyStateFromGstCode(companyState);
    if (companyName) {
      return !stateLabelMatches(place, companyName);
    }
  }

  const customerState = extractGstStateCode(customerGstNumber);
  return customerState ? companyState !== customerState : false;
}

/**
 * Split GST for one taxable amount.
 * Intra-state: CGST + SGST (equal halves; paise remainder on SGST).
 * Inter-state: IGST only.
 */
export function splitGst(
  taxableAmount: number,
  gstRate: number,
  isInterState: boolean,
): { cgst: number; sgst: number; igst: number } {
  const taxable = round2(taxableAmount);
  const rate = Number(gstRate) || 0;
  const tax = round2(taxable * (rate / 100));

  if (isInterState) {
    return { cgst: 0, sgst: 0, igst: tax };
  }

  const cgst = round2(tax / 2);
  const sgst = round2(tax - cgst);
  return { cgst, sgst, igst: 0 };
}

export function computeQuotationTotals(
  lineItems: QuotationLineItemInput[],
  options: {
    companyGstState?: string | null;
    customerGstNumber?: string | null;
    placeOfSupply?: string | null;
    /** When false, all GST amounts are zero (non-GST quotation). Default true. */
    gstEnabled?: boolean;
  },
): QuotationTotals {
  const productLines = lineItems.filter((item) => item.lineType !== "CONFIG");
  const gstEnabled = options.gstEnabled !== false;

  const isInterState = gstEnabled
    ? resolveIsInterState(
        options.companyGstState,
        options.customerGstNumber,
        options.placeOfSupply,
      )
    : false;

  let subtotal = 0;
  let discountTotal = 0;
  let cgstAmount = 0;
  let sgstAmount = 0;
  let igstAmount = 0;

  const computedItems: ComputedLineItem[] = productLines.map((item, index) => {
    const quantity = Number(item.quantity) || 0;
    const unitPrice = Number(item.unitPrice) || 0;
    const discountPercent = Number(item.discountPercent) || 0;
    const gstRate = gstEnabled ? Number(item.gstRate) || 0 : 0;

    const lineSubtotal = round2(quantity * unitPrice);
    const lineDiscount = round2(
      lineSubtotal * (Math.min(100, Math.max(0, discountPercent)) / 100),
    );
    const taxableAmount = round2(lineSubtotal - lineDiscount);
    const { cgst, sgst, igst } = splitGst(
      taxableAmount,
      gstRate,
      isInterState,
    );
    const lineTotal = round2(taxableAmount + cgst + sgst + igst);

    subtotal = round2(subtotal + lineSubtotal);
    discountTotal = round2(discountTotal + lineDiscount);
    cgstAmount = round2(cgstAmount + cgst);
    sgstAmount = round2(sgstAmount + sgst);
    igstAmount = round2(igstAmount + igst);

    return {
      ...item,
      quantity,
      unitPrice,
      discountPercent,
      gstRate,
      sortOrder: index,
      taxableAmount,
      cgst,
      sgst,
      igst,
      lineTotal,
    };
  });

  const taxTotal = round2(cgstAmount + sgstAmount + igstAmount);
  const grandTotal = round2(subtotal - discountTotal + taxTotal);

  return {
    subtotal,
    discountTotal,
    cgstAmount,
    sgstAmount,
    igstAmount,
    taxTotal,
    grandTotal,
    isInterState,
    placeOfSupply: options.placeOfSupply ?? null,
    lineItems: computedItems,
  };
}
