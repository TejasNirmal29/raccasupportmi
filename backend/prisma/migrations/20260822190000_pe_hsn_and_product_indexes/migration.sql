-- Align PE lines with Quote/PO snapshot fields
ALTER TABLE "purchase_enquiry_line_items" ADD COLUMN IF NOT EXISTS "hsnSac" TEXT;

-- Soft-delete-aware unique SKU (active rows only)
CREATE UNIQUE INDEX IF NOT EXISTS "inventory_items_sku_active_uidx"
  ON "inventory_items" ("sku")
  WHERE "deletedAt" IS NULL;

-- Product search / picker scale indexes
CREATE INDEX IF NOT EXISTS "inventory_items_hsnSac_idx"
  ON "inventory_items" ("hsnSac");

CREATE INDEX IF NOT EXISTS "inventory_items_isActive_deletedAt_name_idx"
  ON "inventory_items" ("isActive", "deletedAt", "name");
