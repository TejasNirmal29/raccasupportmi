-- AlterTable
ALTER TABLE "vendors" ADD COLUMN IF NOT EXISTS "secondaryPhone" TEXT;
ALTER TABLE "vendors" ADD COLUMN IF NOT EXISTS "secondaryEmail" TEXT;
