-- Promote inventory_items to products (catalog master). Stock tables keep
-- their names; inventoryItemId columns become productId.

-- ─── Catalog table ────────────────────────────────────────────────────────────
ALTER TABLE "inventory_items" RENAME TO "products";

ALTER TABLE "products" RENAME CONSTRAINT "inventory_items_pkey" TO "products_pkey";

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'inventory_items_productCategoryId_fkey'
  ) THEN
    ALTER TABLE "products"
      RENAME CONSTRAINT "inventory_items_productCategoryId_fkey"
      TO "products_productCategoryId_fkey";
  END IF;
END $$;

ALTER INDEX IF EXISTS "inventory_items_sku_idx" RENAME TO "products_sku_idx";
ALTER INDEX IF EXISTS "inventory_items_hsnSac_idx" RENAME TO "products_hsnSac_idx";
ALTER INDEX IF EXISTS "inventory_items_isActive_name_idx" RENAME TO "products_isActive_name_idx";
ALTER INDEX IF EXISTS "inventory_items_isActive_deletedAt_name_idx" RENAME TO "products_isActive_deletedAt_name_idx";
ALTER INDEX IF EXISTS "inventory_items_deletedAt_idx" RENAME TO "products_deletedAt_idx";
ALTER INDEX IF EXISTS "inventory_items_productCategoryId_idx" RENAME TO "products_productCategoryId_idx";
ALTER INDEX IF EXISTS "inventory_items_sku_active_key" RENAME TO "products_sku_active_key";
ALTER INDEX IF EXISTS "inventory_items_sku_active_uidx" RENAME TO "products_sku_active_uidx";

-- ─── Branch stock ─────────────────────────────────────────────────────────────
ALTER TABLE "inventory_branch_stocks" RENAME COLUMN "inventoryItemId" TO "productId";

ALTER TABLE "inventory_branch_stocks"
  RENAME CONSTRAINT "inventory_branch_stocks_inventoryItemId_fkey"
  TO "inventory_branch_stocks_productId_fkey";

ALTER INDEX IF EXISTS "inventory_branch_stocks_inventoryItemId_branchId_key"
  RENAME TO "inventory_branch_stocks_productId_branchId_key";

-- ─── Movements ────────────────────────────────────────────────────────────────
ALTER TABLE "inventory_movements" RENAME COLUMN "inventoryItemId" TO "productId";

ALTER TABLE "inventory_movements"
  RENAME CONSTRAINT "inventory_movements_inventoryItemId_fkey"
  TO "inventory_movements_productId_fkey";

ALTER INDEX IF EXISTS "inventory_movements_inventoryItemId_branchId_createdAt_idx"
  RENAME TO "inventory_movements_productId_branchId_createdAt_idx";

-- ─── Serials ──────────────────────────────────────────────────────────────────
ALTER TABLE "inventory_item_serials" RENAME COLUMN "inventoryItemId" TO "productId";

ALTER TABLE "inventory_item_serials"
  RENAME CONSTRAINT "inventory_item_serials_inventoryItemId_fkey"
  TO "inventory_item_serials_productId_fkey";

ALTER INDEX IF EXISTS "inventory_item_serials_inventoryItemId_idx"
  RENAME TO "inventory_item_serials_productId_idx";
