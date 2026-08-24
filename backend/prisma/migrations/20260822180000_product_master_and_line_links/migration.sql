-- AlterTable: extend inventory_items (product master)
ALTER TABLE "inventory_items" ADD COLUMN IF NOT EXISTS "hsnSac" TEXT;
ALTER TABLE "inventory_items" ADD COLUMN IF NOT EXISTS "purchasePrice" DECIMAL(12,2);
ALTER TABLE "inventory_items" ADD COLUMN IF NOT EXISTS "defaultGstRate" DECIMAL(5,2);
ALTER TABLE "inventory_items" ADD COLUMN IF NOT EXISTS "defaultWarrantyMonths" INTEGER;
ALTER TABLE "inventory_items" ADD COLUMN IF NOT EXISTS "trackInventory" BOOLEAN NOT NULL DEFAULT true;

-- AlterTable: link document lines to product master
ALTER TABLE "quotation_line_items" ADD COLUMN IF NOT EXISTS "productId" TEXT;
ALTER TABLE "purchase_enquiry_line_items" ADD COLUMN IF NOT EXISTS "productId" TEXT;
ALTER TABLE "purchase_order_line_items" ADD COLUMN IF NOT EXISTS "productId" TEXT;
ALTER TABLE "warranties" ADD COLUMN IF NOT EXISTS "productId" TEXT;

-- CreateIndex
CREATE INDEX IF NOT EXISTS "quotation_line_items_productId_idx" ON "quotation_line_items"("productId");
CREATE INDEX IF NOT EXISTS "purchase_enquiry_line_items_productId_idx" ON "purchase_enquiry_line_items"("productId");
CREATE INDEX IF NOT EXISTS "purchase_order_line_items_productId_idx" ON "purchase_order_line_items"("productId");
CREATE INDEX IF NOT EXISTS "warranties_productId_idx" ON "warranties"("productId");

-- AddForeignKey
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'quotation_line_items_productId_fkey'
  ) THEN
    ALTER TABLE "quotation_line_items"
      ADD CONSTRAINT "quotation_line_items_productId_fkey"
      FOREIGN KEY ("productId") REFERENCES "inventory_items"("id")
      ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'purchase_enquiry_line_items_productId_fkey'
  ) THEN
    ALTER TABLE "purchase_enquiry_line_items"
      ADD CONSTRAINT "purchase_enquiry_line_items_productId_fkey"
      FOREIGN KEY ("productId") REFERENCES "inventory_items"("id")
      ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'purchase_order_line_items_productId_fkey'
  ) THEN
    ALTER TABLE "purchase_order_line_items"
      ADD CONSTRAINT "purchase_order_line_items_productId_fkey"
      FOREIGN KEY ("productId") REFERENCES "inventory_items"("id")
      ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'warranties_productId_fkey'
  ) THEN
    ALTER TABLE "warranties"
      ADD CONSTRAINT "warranties_productId_fkey"
      FOREIGN KEY ("productId") REFERENCES "inventory_items"("id")
      ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;
