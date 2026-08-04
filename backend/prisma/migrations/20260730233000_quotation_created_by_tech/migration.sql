-- Track technician-created quotations for ownership scoping
ALTER TABLE "quotations"
  ADD COLUMN IF NOT EXISTS "createdByTechId" TEXT;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'quotations_createdByTechId_fkey'
  ) THEN
    ALTER TABLE "quotations"
      ADD CONSTRAINT "quotations_createdByTechId_fkey"
      FOREIGN KEY ("createdByTechId") REFERENCES "technicians"("id")
      ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS "quotations_createdByTechId_idx"
  ON "quotations"("createdByTechId");

CREATE INDEX IF NOT EXISTS "quotations_createdByUserId_idx"
  ON "quotations"("createdByUserId");
