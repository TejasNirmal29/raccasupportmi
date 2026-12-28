import test from "node:test";
import assert from "node:assert/strict";
import {
  isFilledPoLineItem,
  mapPoLineItemsPayload,
  poLineSkuHsnBlank,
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

test("mapPoLineItemsPayload saves edited HSN/SKU instead of stale catalog snapshot", () => {
  const [payload] = mapPoLineItemsPayload([
    {
      productId: null,
      description: "Gobbler 2D wired barcode scanner",
      sku: "MJ 2818A",
      hsnSac: "GBS-2D-201",
      quantity: 100,
      unitPrice: 1,
    },
  ]);

  assert.equal(payload.sku, "GBS-2D-201");
  assert.equal(payload.hsnSac, "GBS-2D-201");
});

test("poLineSkuHsnBlank hydrates from saved hsnSac first, falling back to sku", () => {
  assert.equal(
    poLineSkuHsnBlank({
      productId: "prod-1",
      sku: "OLD-CATALOG-SKU",
      hsnSac: "EDITED-PO-SKU",
    }),
    "EDITED-PO-SKU",
  );
  assert.equal(
    poLineSkuHsnBlank({
      productId: "prod-1",
      sku: "FALLBACK-SKU",
      hsnSac: "   ",
    }),
    "FALLBACK-SKU",
  );
});

test("mapPoLineItemsPayload preserves productId and uses edited hsnSac over old sku for linked product", () => {
  const [payload] = mapPoLineItemsPayload([
    {
      productId: "prod-1",
      description: "Linked Product",
      sku: "OLD-CATALOG-SKU",
      hsnSac: "NEW-PO-SKU",
      quantity: 3,
      unitPrice: 500,
    },
  ]);

  assert.equal(payload.productId, "prod-1");
  assert.equal(payload.sku, "NEW-PO-SKU");
  assert.equal(payload.hsnSac, "NEW-PO-SKU");
});

test("hiding SKU / HSN preserves distinct saved values", () => {
  const [payload] = mapPoLineItemsPayload(
    [{ description: "Scanner", sku: "SKU-1", hsnSac: "8471", quantity: 1, unitPrice: 100 }],
    { preserveCodes: true },
  );
  assert.equal(payload.sku, "SKU-1");
  assert.equal(payload.hsnSac, "8471");
});
