import test from "node:test";
import assert from "node:assert/strict";
import {
  buildCustomerPoLinesPayload,
  validateCustomerPoLines,
} from "./lineValidation.js";

test("empty lines array remains valid", () => {
  assert.deepEqual(validateCustomerPoLines([]), { valid: true });
});

test("complete lines pass", () => {
  const result = validateCustomerPoLines([
    { productId: "prod-1", orderedQty: 2 },
    { productId: "prod-2", orderedQty: "5" },
  ]);
  assert.deepEqual(result, { valid: true });
});

test("payload preserves an added catalog line alongside an existing line", () => {
  const payload = buildCustomerPoLinesPayload([
    {
      id: "existing-line",
      productId: "existing-product",
      description: "Existing product",
      sku: "SKU-1",
      uom: "Nos",
      hsnSac: "HSN-1",
      orderedQty: 2,
    },
    {
      productId: "new-product",
      description: " New product ",
      sku: null,
      uom: "Nos",
      hsnSac: null,
      orderedQty: "3",
    },
  ]);

  assert.equal(payload.length, 2);
  assert.equal(payload[1].id, undefined);
  assert.equal(payload[1].productId, "new-product");
  assert.equal(payload[1].description, "New product");
  assert.equal(payload[1].orderedQty, 3);
});

test("truly blank row with no productId and no description is silently skipped", () => {
  const result = validateCustomerPoLines([
    { productId: "prod-1", orderedQty: 1 },
    { productId: "", description: "   ", orderedQty: 3 },
  ]);
  assert.deepEqual(result, { valid: true });

  const payload = buildCustomerPoLinesPayload([
    { productId: "prod-1", orderedQty: 1 },
    { productId: undefined, description: "  ", orderedQty: 3 },
  ]);
  assert.equal(payload.length, 1);
  assert.equal(payload[0].productId, "prod-1");
});

test("description-only row is valid and omits productId in payload", () => {
  const result = validateCustomerPoLines([
    { description: "Custom Fiber Patch Cord", orderedQty: 2 },
  ]);
  assert.deepEqual(result, { valid: true });

  const payload = buildCustomerPoLinesPayload([
    { productId: undefined, description: " Custom Fiber Patch Cord ", orderedQty: "2" },
  ]);
  assert.equal(payload.length, 1);
  assert.equal("productId" in payload[0], false);
  assert.equal(payload[0].description, "Custom Fiber Patch Cord");
  assert.equal(payload[0].orderedQty, 2);
});

test("invalid quantities fail with row number", () => {
  for (const badQty of [0, -1, "", null, undefined, "abc", Number.NaN]) {
    const result = validateCustomerPoLines([
      { productId: "prod-1", orderedQty: badQty },
    ]);
    assert.equal(result.valid, false);
    assert.equal(result.rowNumber, 1);
    assert.equal(result.reason, "invalid_qty");
    assert.match(result.message, /Row 1/);
  }
});

test("rows with metadata (sku, uom, or hsnSac) but no productId or description fail validation", () => {
  for (const partialLine of [
    { sku: "SKU-100", orderedQty: 2 },
    { uom: "Nos", orderedQty: 2 },
    { hsnSac: "8517", orderedQty: 2 },
  ]) {
    const result = validateCustomerPoLines([
      { productId: "prod-1", orderedQty: 1 },
      partialLine,
    ]);
    assert.equal(result.valid, false);
    assert.equal(result.rowNumber, 2);
    assert.equal(result.reason, "missing_item");
    assert.match(result.message, /Row 2/);
    assert.match(result.description, /catalog product/i);
    assert.match(result.description, /description/i);
  }
});
