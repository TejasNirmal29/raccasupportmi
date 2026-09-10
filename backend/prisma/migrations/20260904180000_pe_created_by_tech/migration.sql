-- Track technician-created purchase enquiries for correct FK attribution
ALTER TABLE "purchase_enquiries"
  ADD COLUMN IF NOT EXISTS "createdByTechId" TEXT;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'purchase_enquiries_createdByTechId_fkey'
  ) THEN
    ALTER TABLE "purchase_enquiries"
      ADD CONSTRAINT "purchase_enquiries_createdByTechId_fkey"
      FOREIGN KEY ("createdByTechId") REFERENCES "technicians"("id")
      ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS "purchase_enquiries_createdByTechId_idx"
  ON "purchase_enquiries"("createdByTechId");

CREATE INDEX IF NOT EXISTS "purchase_enquiries_createdByUserId_idx"
  ON "purchase_enquiries"("createdByUserId");
