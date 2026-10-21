import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { computePurchaseOrderTotals } from "../src/modules/purchase-orders/totals.mts";

const sampleLine = {
  description: "Router",
  quantity: 2,
  unitPrice: 1000,
  discountPercent: 10,
  gstRate: 18,
};

describe("purchase order option-aware totals", () => {
  it("excludes GST when disabled but retains the entered rate for later", () => {
    const totals = computePurchaseOrderTotals([sampleLine], {
      companyGstState: "27",
      vendorGstNumber: "27ABCDE1234F1Z5",
      gstEnabled: false,
      showDiscount: true,
    });

    assert.equal(totals.discountTotal, 200);
    assert.equal(totals.taxTotal, 0);
    assert.equal(totals.grandTotal, 1800);
    assert.equal(totals.lineItems[0]?.gstRate, 18);
  });

  it("excludes discount when disabled but retains the entered percentage", () => {
    const totals = computePurchaseOrderTotals([sampleLine], {
      companyGstState: "27",
      vendorGstNumber: "27ABCDE1234F1Z5",
      gstEnabled: true,
      showDiscount: false,
    });

    assert.equal(totals.discountTotal, 0);
    assert.equal(totals.taxTotal, 360);
    assert.equal(totals.grandTotal, 2360);
    assert.equal(totals.lineItems[0]?.discountPercent, 10);
  });

  it("defaults GST to enabled when its option is omitted", () => {
    const totals = computePurchaseOrderTotals([sampleLine], {
      companyGstState: "27",
      vendorGstNumber: "27ABCDE1234F1Z5",
      showDiscount: true,
    });
    assert.equal(totals.grandTotal, 2124);
  });
});
