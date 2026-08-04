-- AlterTable
ALTER TABLE "quotations" ADD COLUMN "fromName" TEXT,
ADD COLUMN "fromTitle" TEXT,
ADD COLUMN "fromPhone" TEXT,
ADD COLUMN "fromEmail" TEXT;

-- AlterTable
ALTER TABLE "quotation_settings" ADD COLUMN "bankAccounts" JSONB;