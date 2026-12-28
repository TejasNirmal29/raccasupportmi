import test from "node:test";
import assert from "node:assert/strict";
import { CreatePurchaseOrderDto } from "@modules/purchase-orders/dto.mts";

const baseCreatePayload = {
  vendorId: "clx1234567890abcdefghijkl",
  issueDate: "2026-01-01",
  validUntil: "2026-01-15",
  lineItems: [
    {
      description: "Barcode Scanner",
      quantity: 2,
      unitPrice: 1500,
      gstRate: 18,
    },
  ],
};

test("CreatePurchaseOrderDto requires non-blank SKU/HSN when showSkuHsn is true", () => {
  const res = CreatePurchaseOrderDto.safeParse({
    ...baseCreatePayload,
    showSkuHsn: true,
    lineItems: [{ ...baseCreatePayload.lineItems[0], hsnSac: "   " }],
  });
  assert.equal(res.success, false);
  if (!res.success) {
    assert.deepEqual(res.error.issues[0]?.path, ["lineItems", 0, "hsnSac"]);
  }
});

test("CreatePurchaseOrderDto allows missing SKU/HSN when showSkuHsn is false", () => {
  const res = CreatePurchaseOrderDto.safeParse({
    ...baseCreatePayload,
    showSkuHsn: false,
  });
  assert.equal(res.success, true);
});

test("CreatePurchaseOrderDto preserves saved hsnSac when showSkuHsn is false", () => {
  const res = CreatePurchaseOrderDto.safeParse({
    ...baseCreatePayload,
    showSkuHsn: false,
    lineItems: [{ ...baseCreatePayload.lineItems[0], hsnSac: "8471" }],
  });
  assert.equal(res.success, true);
  if (res.success) {
    assert.equal(res.data.lineItems[0]?.hsnSac, "8471");
  }
});

test("CreatePurchaseOrderDto accepts legacy sku when showSkuHsn is true", () => {
  const res = CreatePurchaseOrderDto.safeParse({
    ...baseCreatePayload,
    showSkuHsn: true,
    lineItems: [{ ...baseCreatePayload.lineItems[0], sku: "LEGACY-SKU-1" }],
  });
  assert.equal(res.success, true);
});
