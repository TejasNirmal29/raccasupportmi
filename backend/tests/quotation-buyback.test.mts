import test from "node:test";
import assert from "node:assert/strict";
import { computeBuybackTotals, buybackItemSchema } from "../src/modules/quotations/buyback.mjs";
import { CreateCustomerPoDto } from "../src/modules/customer-pos/dto.mts";

test("computeBuybackTotals: 118000 grandTotal - 20000 buyback = 98000 payable", () => {
  const res = computeBuybackTotals(
    [{ totalCost: 12000 }, { totalCost: "8000.00" }],
    118000,
  );
  assert.equal(res.buybackTotal.toFixed(2), "20000.00");
  assert.equal(res.payableAmount.toFixed(2), "98000.00");
});

test("computeBuybackTotals: positive and negative totalCost produce the same payable without double deduction", () => {
  const pos = computeBuybackTotals(
    [{ totalCost: 12000 }, { totalCost: "8000.00" }],
    118000,
  );
  const neg = computeBuybackTotals(
    [{ totalCost: -12000 }, { totalCost: "-8000.00" }],
    118000,
  );
  assert.equal(pos.buybackTotal.toFixed(2), "20000.00");
  assert.equal(pos.payableAmount.toFixed(2), "98000.00");
  assert.equal(neg.buybackTotal.toFixed(2), "20000.00");
  assert.equal(neg.payableAmount.toFixed(2), "98000.00");
});

test("buybackItemSchema: normalizes negative totalCost to positive magnitude", () => {
  const parsed = buybackItemSchema.parse({
    productName: "Old UPS",
    totalCost: -8500,
  });
  assert.equal(parsed.totalCost, 8500);
});

test("computeBuybackTotals: allows buybackTotal exceeding grandTotal with payableAmount floored at 0", () => {
  const res = computeBuybackTotals([{ totalCost: 11000 }], 10023);
  assert.equal(res.buybackTotal.toFixed(2), "11000.00");
  assert.equal(res.payableAmount.toFixed(2), "0.00");
});

test("buybackItemSchema: supports custom product without productId and does not multiply by quantity", () => {
  const parsed = buybackItemSchema.parse({
    productName: "Old Dell Latitude 5420",
    sku: "DL-5420",
    quantity: 5,
    totalCost: 20000,
    remarks: "Working condition",
  });
  assert.equal(parsed.productId, undefined);
  assert.equal(parsed.quantity, 5);
  assert.equal(parsed.totalCost, 20000);
});

test("CreateCustomerPoDto: strips legacy applyBuybackCredit field", () => {
  const base = {
    poNumber: "CPO-001",
    customerId: "c123456789012345678901234",
    receivedDate: "2026-12-21",
  };
  assert.equal("applyBuybackCredit" in CreateCustomerPoDto.parse(base), false);
  assert.equal(
    "applyBuybackCredit" in
      CreateCustomerPoDto.parse({ ...base, applyBuybackCredit: true }),
    false,
  );
});
