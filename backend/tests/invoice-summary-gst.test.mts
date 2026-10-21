import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  buildPdfSummaryRows,
  buildInvoiceSummaryRows,
} from "../src/modules/quotations/export-invoice-summary.mts";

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
  it("uses concise subtotal, GST, and grand-total rows in PDFs", () => {
    const rows = buildPdfSummaryRows(
      quote({
        cgstAmount: 60,
        sgstAmount: 60,
        taxTotal: 120,
        grandTotal: 1120,
      }),
    );
    assert.deepEqual(rows.map((row) => row.label), ["Subtotal", "GST", "Grand Total"]);
    assert.equal(rows[1]?.amount, 120);
  });

  it("omits a zero GST row from the PDF summary", () => {
    const rows = buildPdfSummaryRows(quote({
      lineItems: [{ gstRate: 12 }],
    }));
    assert.deepEqual(rows.map((row) => row.label), ["Subtotal", "Grand Total"]);
  });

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
    assert.deepEqual(labels, ["Total"]);
  });
});

describe("isGstEnabledForQuote", () => {
  it("DRAFT follows live settings even if quote snapshot is true", async () => {
    const { isGstEnabledForQuote } = await import(
      "../src/modules/quotations/gst-enabled.mts"
    );
    assert.equal(
      isGstEnabledForQuote(
        { status: "DRAFT", gstEnabled: true },
        { gstEnabled: false },
      ),
      false,
    );
    assert.equal(
      isGstEnabledForQuote(
        { status: "DRAFT", gstEnabled: false },
        { gstEnabled: true },
      ),
      true,
    );
  });

  it("non-DRAFT keeps quote snapshot", async () => {
    const { isGstEnabledForQuote } = await import(
      "../src/modules/quotations/gst-enabled.mts"
    );
    assert.equal(
      isGstEnabledForQuote(
        { status: "SENT", gstEnabled: true },
        { gstEnabled: false },
      ),
      true,
    );
    assert.equal(
      isGstEnabledForQuote(
        { status: "SENT", gstEnabled: false },
        { gstEnabled: true },
      ),
      false,
    );
  });
});

describe("withExportGstTotals", () => {
  it("recomputes DRAFT totals when live GST is off but snapshot still has tax", async () => {
    const { withExportGstTotals } = await import(
      "../src/modules/quotations/export-gst-totals.mts"
    );
    const quotation = {
      status: "DRAFT",
      gstEnabled: true,
      companyGstState: "27",
      placeOfSupply: "Maharashtra",
      billingGstNumber: "27AAAAA0000A1Z5",
      customer: { gstNumber: "27AAAAA0000A1Z5" },
      subtotal: 1000,
      discountTotal: 0,
      cgstAmount: 90,
      sgstAmount: 90,
      igstAmount: 0,
      taxTotal: 180,
      grandTotal: 1180,
      isInterState: false,
      lineItems: [
        {
          id: "1",
          sortOrder: 0,
          lineType: "PRODUCT",
          description: "Item",
          sku: null,
          uom: "NOS",
          hsnSac: null,
          quantity: 1,
          unitPrice: 1000,
          discountPercent: 0,
          taxableAmount: 1000,
          gstRate: 18,
          cgst: 90,
          sgst: 90,
          igst: 0,
          lineTotal: 1180,
          warrantyMonths: null,
          warrantyNotes: null,
        },
      ],
    };
    const out = withExportGstTotals(quotation as never, { gstEnabled: false });
    assert.equal(out.gstEnabled, false);
    assert.equal(out.taxTotal, 0);
    assert.equal(out.grandTotal, 1000);
    assert.equal(out.lineItems[0]?.gstRate, 0);
    assert.equal(out.lineItems[0]?.lineTotal, 1000);
  });

  it("leaves SENT quotes unchanged when settings GST is off", async () => {
    const { withExportGstTotals } = await import(
      "../src/modules/quotations/export-gst-totals.mts"
    );
    const quotation = {
      status: "SENT",
      gstEnabled: true,
      taxTotal: 180,
      grandTotal: 1180,
      lineItems: [],
    };
    const out = withExportGstTotals(quotation as never, { gstEnabled: false });
    assert.equal(out.taxTotal, 180);
    assert.equal(out.grandTotal, 1180);
  });
});
