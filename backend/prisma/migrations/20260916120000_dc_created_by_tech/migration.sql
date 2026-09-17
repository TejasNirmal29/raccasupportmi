ALTER TABLE "delivery_challans"
  ADD COLUMN IF NOT EXISTS "createdByTechId" TEXT;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'delivery_challans_createdByTechId_fkey'
  ) THEN
    ALTER TABLE "delivery_challans"
      ADD CONSTRAINT "delivery_challans_createdByTechId_fkey"
      FOREIGN KEY ("createdByTechId") REFERENCES "technicians"("id")
      ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS "delivery_challans_createdByTechId_idx"
  ON "delivery_challans"("createdByTechId");

CREATE INDEX IF NOT EXISTS "delivery_challans_createdByUserId_idx"
  ON "delivery_challans"("createdByUserId");
