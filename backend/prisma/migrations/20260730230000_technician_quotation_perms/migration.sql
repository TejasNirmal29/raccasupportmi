-- Opt-in quotation permissions for technicians (create is DRAFT-only in app)
ALTER TABLE "technicians"
  ADD COLUMN IF NOT EXISTS "quotationCanCreate" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "quotationCanEdit" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "quotationCanExport" BOOLEAN NOT NULL DEFAULT false;
