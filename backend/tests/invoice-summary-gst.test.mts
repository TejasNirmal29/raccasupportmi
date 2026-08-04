import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { buildInvoiceSummaryRows } from "../src/modules/quotations/export-invoice-summary.mts";

function quote(partial: Record<string, unknown>) {
  return {
    subtotal: 1000,
    discountTotal: 0,
    cgstAmount: 0,
    sgstAmount: 0,
    igstAmount: 0,
    taxTotal: 0,
    grandTotal: 1000,
    isInterState: false,
    lineItems: [],
    ...partial,
  } as Parameters<typeof buildInvoiceSummaryRows>[0];
}

describe("invoice summary GST rows", () => {
  it("shows CGST @ 9% and SGST @ 9% for intra-state 18%", () => {
    const rows = buildInvoiceSummaryRows(
      quote({
        cgstAmount: 90,
        sgstAmount: 90,
        taxTotal: 180,
        grandTotal: 1180,
        isInterState: false,
        lineItems: [{ gstRate: 18 }],
      }),
    );
    const labels = rows.map((r) => r.label);
    assert.ok(labels.includes("Taxable Amount"));
    assert.ok(labels.includes("CGST @ 9%"));
    assert.ok(labels.includes("SGST @ 9%"));
    assert.ok(labels.includes("Total Tax"));
    assert.ok(!labels.some((l) => l.startsWith("IGST")));
  });

  it("shows IGST @ 18% for inter-state and hides CGST/SGST", () => {
    const rows = buildInvoiceSummaryRows(
      quote({
        igstAmount: 180,
        taxTotal: 180,
        grandTotal: 1180,
        isInterState: true,
        lineItems: [{ gstRate: 18 }],
      }),
    );
    const labels = rows.map((r) => r.label);
    assert.ok(labels.includes("IGST @ 18%"));
    assert.ok(!labels.some((l) => l.startsWith("CGST")));
    assert.ok(!labels.some((l) => l.startsWith("SGST")));
  });

  it("hides all GST rows when gstEnabled is false", () => {
    const rows = buildInvoiceSummaryRows(
      quote({
        cgstAmount: 90,
        sgstAmount: 90,
        taxTotal: 180,
        grandTotal: 1180,
        isInterState: false,
        lineItems: [{ gstRate: 18 }],
      }),
      false,
    );
    const labels = rows.map((r) => r.label);
    assert.deepEqual(labels, ["Subtotal", "Grand Total"]);
  });
});
