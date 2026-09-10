-- Applied historically; restores missing migration file for migrate history.
-- Technicians.designation (optional job title)
ALTER TABLE "technicians"
  ADD COLUMN IF NOT EXISTS "designation" TEXT;
