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
});
