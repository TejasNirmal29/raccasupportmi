UPDATE "purchase_orders"
SET
  "billingGstNumber" = "sellerGstin",
  "shippingGstNumber" = "sellerGstin"
WHERE "sellerGstin" IS NOT NULL
  AND (
    "billingGstNumber" IS DISTINCT FROM "sellerGstin"
    OR "shippingGstNumber" IS DISTINCT FROM "sellerGstin"
  );
