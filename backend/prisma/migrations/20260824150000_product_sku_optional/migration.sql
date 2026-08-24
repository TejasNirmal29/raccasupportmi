-- SKU is optional on the product catalog.
ALTER TABLE "products" ALTER COLUMN "sku" DROP NOT NULL;

-- Keep uniqueness only when a SKU is present (Postgres already allows multiple NULLs).
DROP INDEX IF EXISTS "products_sku_active_uidx";
DROP INDEX IF EXISTS "products_sku_active_key";
CREATE UNIQUE INDEX IF NOT EXISTS "products_sku_active_uidx"
  ON "products" ("sku")
  WHERE "deletedAt" IS NULL AND "sku" IS NOT NULL;
