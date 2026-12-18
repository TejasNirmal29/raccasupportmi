import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  invoiceColumnKeys,
  quoteColumnVisibility,
} from "../src/modules/quotations/quote-columns.mts";

describe("quotation display columns", () => {
  it("shows UOM by default when an older quote has no visibility snapshot", () => {
    const visible = quoteColumnVisibility({ pricingMode: "TOTAL" }, null);

    assert.equal(visible.showUom, true);
    assert.ok(invoiceColumnKeys(visible).includes("per"));
  });

  it("keeps UOM visible even when an old quote stored it as hidden", () => {
    const visible = quoteColumnVisibility({ showUom: false }, { showUom: false });

    assert.equal(visible.showUom, true);
    assert.ok(invoiceColumnKeys(visible).includes("per"));
  });

  it("keeps SKU/HSN and discount independent in One total mode", () => {
    const visible = quoteColumnVisibility({
      pricingMode: "TOTAL",
      showSkuHsn: true,
      showUom: true,
      showDiscount: true,
      gstEnabled: true,
    });

    assert.deepEqual(invoiceColumnKeys(visible), [
      "sl",
      "description",
      "hsn",
      "qty",
      "per",
      "disc",
      "gst",
    ]);
  });

  it("hides only the selected optional columns in One total mode", () => {
    const visible = quoteColumnVisibility({
      pricingMode: "TOTAL",
      showSkuHsn: false,
      showUom: true,
      showDiscount: false,
      gstEnabled: true,
    });

    assert.deepEqual(invoiceColumnKeys(visible), [
      "sl",
      "description",
      "qty",
      "per",
      "gst",
    ]);
  });

  it("never includes purchasePrice or purchaseTotalAmount in PDF visibility even if set on quotation", () => {
    const visible = quoteColumnVisibility(
      {
        showPurchasePrice: true,
        showPurchaseTotalAmount: true,
        showInternalNote: true,
      },
      null,
    );

    assert.equal(visible.showPurchasePrice, false);
    assert.equal(visible.showPurchaseTotalAmount, false);
    assert.equal(visible.showInternalNote, false);
    const keys = invoiceColumnKeys(visible);
    assert.equal(keys.includes("purchasePrice"), false);
    assert.equal(keys.includes("purchaseTotalAmount"), false);
    assert.equal(keys.includes("internalNote"), false);
  });
});
