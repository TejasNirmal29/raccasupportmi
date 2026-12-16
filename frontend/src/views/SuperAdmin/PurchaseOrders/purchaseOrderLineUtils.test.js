import test from "node:test";
import assert from "node:assert/strict";
import {
  isFilledPoLineItem,
  mapPoLineItemsPayload,
} from "./purchaseOrderLineUtils.js";

test("isFilledPoLineItem includes complete catalog line without SKU or HSN", () => {
  assert.equal(
    isFilledPoLineItem({
      productId: "prod-no-sku",
      description: "Catalog Product Without SKU",
      sku: "",
      hsnSac: undefined,
      quantity: 2,
      unitPrice: 1500,
    }),
    true,
  );
});

test("isFilledPoLineItem still rejects lines missing description, quantity, or unitPrice", () => {
  assert.equal(
    isFilledPoLineItem({ description: "   ", quantity: 1, unitPrice: 100 }),
    false,
  );
  assert.equal(
    isFilledPoLineItem({ description: "Item", quantity: null, unitPrice: 100 }),
    false,
  );
  assert.equal(
    isFilledPoLineItem({ description: "Item", quantity: 1, unitPrice: null }),
    false,
  );
});

test("mapPoLineItemsPayload keeps no-SKU/no-HSN catalog line with nullable sku/hsnSac alongside existing lines", () => {
  const payload = mapPoLineItemsPayload([
    {
      productId: "prod-1",
      description: "Existing Item",
      sku: "SKU-001",
      uom: "Nos",
      hsnSac: "SKU-001",
      quantity: 3,
      unitPrice: 500,
      discountPercent: 5,
      gstRate: 18,
    },
    {
      productId: "prod-2",
      description: "  Catalog Item Without SKU/HSN  ",
      sku: "",
      uom: "Nos",
      hsnSac: null,
      quantity: 2,
      unitPrice: 1200,
      discountPercent: 0,
      gstRate: 18,
    },
    {
      description: "",
      quantity: 1,
      unitPrice: 100,
    },
  ]);

  assert.equal(payload.length, 2);
  assert.deepEqual(payload[0], {
    sortOrder: 0,
    lineType: "PRODUCT",
    productId: "prod-1",
    description: "Existing Item",
    sku: "SKU-001",
    uom: "Nos",
    hsnSac: "SKU-001",
    quantity: 3,
    unitPrice: 500,
    discountPercent: 5,
    gstRate: 18,
  });
  assert.deepEqual(payload[1], {
    sortOrder: 1,
    lineType: "PRODUCT",
    productId: "prod-2",
    description: "Catalog Item Without SKU/HSN",
    sku: null,
    uom: "Nos",
    hsnSac: null,
    quantity: 2,
    unitPrice: 1200,
    discountPercent: 0,
    gstRate: 18,
  });
});
