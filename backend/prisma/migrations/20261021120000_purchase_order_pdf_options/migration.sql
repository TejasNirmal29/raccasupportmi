ALTER TABLE "purchase_orders"
  ADD COLUMN "gstEnabled" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN "showSkuHsn" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "showDiscount" BOOLEAN NOT NULL DEFAULT false;

-- Existing POs already applied any saved discounts to their totals. Preserve
-- that behavior for those records while allowing new POs to opt in explicitly.
UPDATE "purchase_orders"
SET "showDiscount" = true
WHERE "discountTotal" > 0;
