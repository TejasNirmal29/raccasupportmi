import { computeQuotationTotals } from "./gst.mts";
import { isGstEnabledForQuote } from "./gst-enabled.mts";
import type { IQuotation } from "./interface.mts";

/**
 * DRAFT exports follow live GST settings. Recompute totals so PDF/Excel
 * never show tax-inclusive amounts after GST was turned off (or vice versa)
 * without an intervening save.
 */
export function withExportGstTotals(
  quotation: IQuotation,
  settings: Record<string, unknown> | null | undefined,
): IQuotation {
  if (quotation.status !== "DRAFT") return quotation;

  const gstEnabled = isGstEnabledForQuote(quotation, settings);
  const snapshotOn = quotation.gstEnabled !== false;
  const taxAlreadyZero = Number(quotation.taxTotal) === 0;

  if (gstEnabled === snapshotOn && (gstEnabled || taxAlreadyZero)) {
    return quotation;
  }

  const totals = computeQuotationTotals(
    quotation.lineItems.map((li) => ({
      lineType: "PRODUCT" as const,
      description: li.description,
      sku: li.sku,
      uom: li.uom,
      hsnSac: li.hsnSac,
      quantity: Number(li.quantity),
      unitPrice: Number(li.unitPrice),
      discountPercent: Number(li.discountPercent) || 0,
      gstRate: gstEnabled ? Number(li.gstRate) || 0 : 0,
      warrantyMonths: li.warrantyMonths,
      warrantyNotes: li.warrantyNotes,
    })),
    {
      gstEnabled,
      companyGstState: gstEnabled ? quotation.companyGstState : null,
      customerGstNumber: gstEnabled
        ? (quotation.billingGstNumber ?? quotation.customer?.gstNumber)
        : null,
      placeOfSupply: gstEnabled ? quotation.placeOfSupply : null,
    },
  );

  const bySort = new Map(totals.lineItems.map((li) => [li.sortOrder, li]));

  return {
    ...quotation,
    gstEnabled,
    companyGstState: gstEnabled ? quotation.companyGstState : null,
    isInterState: totals.isInterState,
    subtotal: totals.subtotal,
    discountTotal: totals.discountTotal,
    cgstAmount: totals.cgstAmount,
    sgstAmount: totals.sgstAmount,
    igstAmount: totals.igstAmount,
    taxTotal: totals.taxTotal,
    grandTotal: totals.grandTotal,
    lineItems: quotation.lineItems.map((li, index) => {
      const computed = bySort.get(index);
      if (!computed) {
        return {
          ...li,
          gstRate: gstEnabled ? li.gstRate : 0,
          cgst: 0,
          sgst: 0,
          igst: 0,
          lineTotal: Number(li.taxableAmount) || 0,
        };
      }
      return {
        ...li,
        gstRate: computed.gstRate,
        taxableAmount: computed.taxableAmount,
        cgst: computed.cgst,
        sgst: computed.sgst,
        igst: computed.igst,
        lineTotal: computed.lineTotal,
      };
    }),
  };
}
