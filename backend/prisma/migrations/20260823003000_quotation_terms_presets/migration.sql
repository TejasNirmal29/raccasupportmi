-- AlterTable
ALTER TABLE "quotations" ADD COLUMN IF NOT EXISTS "termsCategory" TEXT;

-- AlterTable
ALTER TABLE "quotation_settings" ADD COLUMN IF NOT EXISTS "termsPresets" JSONB;
