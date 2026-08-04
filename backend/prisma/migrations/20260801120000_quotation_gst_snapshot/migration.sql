-- AlterTable
ALTER TABLE "quotations" ADD COLUMN IF NOT EXISTS "gstEnabled" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "quotations" ADD COLUMN IF NOT EXISTS "companyGstState" TEXT;

-- Backfill company GST state from settings (single-row table) when present
UPDATE "quotations" q
SET "companyGstState" = s."companyGstState"
FROM "quotation_settings" s
WHERE q."companyGstState" IS NULL
  AND s."companyGstState" IS NOT NULL
  AND q."gstEnabled" = true;
