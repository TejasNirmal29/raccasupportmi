-- AlterTable
ALTER TABLE "customers" ADD COLUMN IF NOT EXISTS "secondaryPocPhone" TEXT;
ALTER TABLE "customers" ADD COLUMN IF NOT EXISTS "secondaryPocEmail" TEXT;
