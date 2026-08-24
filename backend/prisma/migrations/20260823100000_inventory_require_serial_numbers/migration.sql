-- Product-level serial tracking policy (set at item creation, not per stock add)
ALTER TABLE "inventory_items" ADD COLUMN IF NOT EXISTS "requireSerialNumbers" BOOLEAN NOT NULL DEFAULT true;

-- Non-stock products should not require serials
UPDATE "inventory_items"
SET "requireSerialNumbers" = false
WHERE "trackInventory" = false;
