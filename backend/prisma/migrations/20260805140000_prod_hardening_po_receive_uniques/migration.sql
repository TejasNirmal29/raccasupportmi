-- PO receive idempotency
ALTER TABLE "purchase_orders" ADD COLUMN IF NOT EXISTS "receivedAt" TIMESTAMP(3);

-- Soft-delete friendly unique constraints (active rows only)
DROP INDEX IF EXISTS "inventory_items_sku_key";
CREATE UNIQUE INDEX IF NOT EXISTS "inventory_items_sku_active_key"
  ON "inventory_items" ("sku") WHERE "deletedAt" IS NULL;

DROP INDEX IF EXISTS "inventory_item_serials_serialNumber_key";
CREATE UNIQUE INDEX IF NOT EXISTS "inventory_item_serials_serialNumber_active_key"
  ON "inventory_item_serials" ("serialNumber") WHERE "deletedAt" IS NULL;

DROP INDEX IF EXISTS "vendors_code_key";
CREATE UNIQUE INDEX IF NOT EXISTS "vendors_code_active_key"
  ON "vendors" ("code") WHERE "deletedAt" IS NULL AND "code" IS NOT NULL;

-- List filter indexes
CREATE INDEX IF NOT EXISTS "purchase_orders_isDeleted_branchId_status_issueDate_idx"
  ON "purchase_orders" ("isDeleted", "branchId", "status", "issueDate");

CREATE INDEX IF NOT EXISTS "purchase_enquiries_isDeleted_branchId_status_issueDate_idx"
  ON "purchase_enquiries" ("isDeleted", "branchId", "status", "issueDate");

CREATE INDEX IF NOT EXISTS "inventory_items_sku_idx" ON "inventory_items" ("sku");
CREATE INDEX IF NOT EXISTS "inventory_item_serials_serialNumber_idx"
  ON "inventory_item_serials" ("serialNumber");
CREATE INDEX IF NOT EXISTS "vendors_code_idx" ON "vendors" ("code");
CREATE INDEX IF NOT EXISTS "inventory_movements_referenceType_referenceId_idx"
  ON "inventory_movements" ("referenceType", "referenceId");
