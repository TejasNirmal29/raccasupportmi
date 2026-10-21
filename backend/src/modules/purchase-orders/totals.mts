import {
  computeQuotationTotals,
  type QuotationLineItemInput,
  type QuotationTotals,
} from "../quotations/gst.mts";

export type PurchaseOrderLineInput = Omit<QuotationLineItemInput, "gstRate"> & {
  sortOrder?: number;
  gstRate?: number;
};

export interface PurchaseOrderCalculationOptions {
  companyGstState?: string | null;
  vendorGstNumber?: string | null;
  placeOfSupply?: string | null;
  gstEnabled?: boolean;
  showDiscount?: boolean;
}

/** Compute server-authoritative totals while retaining entered rates for later re-enabling. */
export function computePurchaseOrderTotals(
  lineItems: PurchaseOrderLineInput[],
  options: PurchaseOrderCalculationOptions,
): QuotationTotals {
  const gstEnabled = options.gstEnabled !== false;
  const showDiscount = options.showDiscount === true;
  const retainedInputs = lineItems.map((item) => ({
    ...item,
    gstRate: Number(item.gstRate) || 0,
    discountPercent: Number(item.discountPercent) || 0,
  }));

  const totals = computeQuotationTotals(
    retainedInputs.map((item) => ({
      ...item,
      gstRate: item.gstRate,
      discountPercent: showDiscount ? item.discountPercent : 0,
    })),
    {
      companyGstState: options.companyGstState,
      customerGstNumber: options.vendorGstNumber,
      placeOfSupply: options.placeOfSupply,
      gstEnabled,
    },
  );

  const retainedProductInputs = retainedInputs.filter(
    (item) => item.lineType !== "CONFIG",
  );

  return {
    ...totals,
    lineItems: totals.lineItems.map((line, index) => ({
      ...line,
      gstRate: retainedProductInputs[index]?.gstRate ?? line.gstRate,
      discountPercent:
        retainedProductInputs[index]?.discountPercent ?? line.discountPercent,
    })),
  };
}
