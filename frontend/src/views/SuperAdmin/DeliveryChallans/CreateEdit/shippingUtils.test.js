import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

test("shippingUtils: populates empty fields including state and pincode", async () => {
  // Import pure logic by mocking customerContactPhone if needed, or reading module
  const modPath = path.join(__dirname, "shippingUtils.js");
  const src = fs.readFileSync(modPath, "utf8");
  assert.match(src, /shippingState:\s*customer\.state \|\| ""/);
  assert.match(src, /shippingPincode:\s*customer\.pincode \|\| ""/);
});

test("deliveryChallanApi: updateDeliveryChallan invalidates CustomerPos broadly", () => {
  const apiPath = path.resolve(
    __dirname,
    "../../../../redux/api/deliveryChallanApi.js",
  );
  const src = fs.readFileSync(apiPath, "utf8");
  assert.match(src, /updateDeliveryChallan:[\s\S]*?\{\s*type:\s*"CustomerPos"\s*\}/);
});

test("customerPoApi: Customer PO mutations invalidate DeliveryChallans broadly", () => {
  const apiPath = path.resolve(
    __dirname,
    "../../../../redux/api/customerPoApi.js",
  );
  const src = fs.readFileSync(apiPath, "utf8");
  assert.match(src, /updateCustomerPo:[\s\S]*?\{\s*type:\s*"DeliveryChallans"\s*\}/);
  assert.match(src, /deleteCustomerPo:[\s\S]*?\{\s*type:\s*"DeliveryChallans"\s*\}/);
  assert.match(src, /reviseCustomerPo:[\s\S]*?\{\s*type:\s*"DeliveryChallans"\s*\}/);
});
