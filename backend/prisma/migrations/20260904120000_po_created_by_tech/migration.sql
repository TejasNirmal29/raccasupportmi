-- Track technician-created purchase orders for correct FK attribution
ALTER TABLE "purchase_orders"
  ADD COLUMN IF NOT EXISTS "createdByTechId" TEXT;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'purchase_orders_createdByTechId_fkey'
  ) THEN
    ALTER TABLE "purchase_orders"
      ADD CONSTRAINT "purchase_orders_createdByTechId_fkey"
      FOREIGN KEY ("createdByTechId") REFERENCES "technicians"("id")
      ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS "purchase_orders_createdByTechId_idx"
  ON "purchase_orders"("createdByTechId");

CREATE INDEX IF NOT EXISTS "purchase_orders_createdByUserId_idx"
  ON "purchase_orders"("createdByUserId");
