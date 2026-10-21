import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  computeQuotationTotals,
  extractGstStateCode,
  normalizeStateLabel,
  resolveIsInterState,
  splitGst,
} from "../src/modules/quotations/gst.mts";

describe("GST helpers", () => {
  it("extracts state code from GSTIN", () => {
    assert.equal(extractGstStateCode("27AAAAA0000A1Z5"), "27");
    assert.equal(extractGstStateCode("bad"), null);
  });

  it("normalizes state labels", () => {
    assert.equal(
      normalizeStateLabel("Dadra & Nagar Haveli"),
      normalizeStateLabel("Dadra and Nagar Haveli"),
    );
    assert.equal(
      resolveIsInterState("27", null, "Nashik, Maharashtra"),
      false,
    );
  });

  it("detects interstate vs intrastate", () => {
    assert.equal(resolveIsInterState("27", "27AAAAA0000A1Z5"), false);
    assert.equal(resolveIsInterState("27", "29AAAAA0000A1Z5"), true);
    assert.equal(resolveIsInterState("27", null, "27"), false);
    assert.equal(resolveIsInterState("27", null, "29"), true);
    assert.equal(resolveIsInterState("27", null, "Maharashtra"), false);
    assert.equal(resolveIsInterState("27", null, "Karnataka"), true);
    assert.equal(resolveIsInterState("27", null, "MAHARASHTRA"), false);
  });

  it("splits GST without paise drift", () => {
    const intra = splitGst(100.01, 18, false);
    assert.equal(roundSum(intra.cgst, intra.sgst), 18);
    assert.equal(intra.igst, 0);

    const inter = splitGst(100, 18, true);
    assert.equal(inter.igst, 18);
    assert.equal(inter.cgst, 0);
    assert.equal(inter.sgst, 0);
  });

  it("splits 18% GST into 9% CGST + 9% SGST (intra-state)", () => {
    const half = splitGst(1000, 18, false);
    assert.equal(half.cgst, 90);
    assert.equal(half.sgst, 90);
    assert.equal(half.igst, 0);
  });

  it("uses place of supply before recipient GSTIN when determining tax type", () => {
    // Place of supply in Maharashtra controls even if recipient GSTIN is Karnataka.
    assert.equal(
      resolveIsInterState("27", "29AAAAA0000A1Z5", "Maharashtra"),
      false,
    );
    // Karnataka place of supply controls even if recipient GSTIN is Maharashtra.
    assert.equal(
      resolveIsInterState("27", "27AAAAA0000A1Z5", "Karnataka"),
      true,
    );
  });

  it("computes CGST/SGST for intrastate line items", () => {
    const totals = computeQuotationTotals(
      [
        {
          description: "Item",
          quantity: 2,
          unitPrice: 100,
          discountPercent: 0,
          gstRate: 18,
        },
      ],
      { companyGstState: "27", customerGstNumber: "27AAAAA0000A1Z5" },
    );
    assert.equal(totals.isInterState, false);
    assert.equal(totals.subtotal, 200);
    assert.equal(totals.cgstAmount, 18);
    assert.equal(totals.sgstAmount, 18);
    assert.equal(totals.igstAmount, 0);
    assert.equal(totals.taxTotal, 36);
    assert.equal(totals.grandTotal, 236);
  });

  it("computes IGST for interstate line items", () => {
    const totals = computeQuotationTotals(
      [
        {
          description: "Item",
          quantity: 1,
          unitPrice: 1000,
          discountPercent: 10,
          gstRate: 18,
        },
      ],
      { companyGstState: "27", customerGstNumber: "29AAAAA0000A1Z5" },
    );
    assert.equal(totals.isInterState, true);
    assert.equal(totals.subtotal, 1000);
    assert.equal(totals.discountTotal, 100);
    assert.equal(totals.igstAmount, 162);
    assert.equal(totals.cgstAmount, 0);
    assert.equal(totals.grandTotal, 1062);
  });

  it("uses place-of-supply name when GSTIN missing (intra Maharashtra)", () => {
    const totals = computeQuotationTotals(
      [
        {
          description: "Item",
          quantity: 1,
          unitPrice: 1000,
          discountPercent: 0,
          gstRate: 18,
        },
      ],
      { companyGstState: "27", placeOfSupply: "Maharashtra" },
    );
    assert.equal(totals.isInterState, false);
    assert.equal(totals.cgstAmount, 90);
    assert.equal(totals.sgstAmount, 90);
    assert.equal(totals.igstAmount, 0);
  });

  it("zeros all tax when gstEnabled is false", () => {
    const totals = computeQuotationTotals(
      [
        {
          description: "Item",
          quantity: 1,
          unitPrice: 1000,
          discountPercent: 0,
          gstRate: 18,
        },
      ],
      {
        companyGstState: "27",
        customerGstNumber: "27AAAAA0000A1Z5",
        gstEnabled: false,
      },
    );
    assert.equal(totals.isInterState, false);
    assert.equal(totals.cgstAmount, 0);
    assert.equal(totals.sgstAmount, 0);
    assert.equal(totals.igstAmount, 0);
    assert.equal(totals.taxTotal, 0);
    assert.equal(totals.grandTotal, 1000);
    assert.equal(totals.lineItems[0].gstRate, 0);
  });

  it("allows empty line items for incomplete drafts", () => {
    const totals = computeQuotationTotals([], {
      companyGstState: "27",
      customerGstNumber: "27AAAAA0000A1Z5",
    });
    assert.equal(totals.subtotal, 0);
    assert.equal(totals.grandTotal, 0);
    assert.equal(totals.lineItems.length, 0);
  });
});

function roundSum(a: number, b: number) {
  return Math.round((a + b) * 100) / 100;
}
