-- AlterTable: approved amount at final-approve (nullable for legacy rows)
ALTER TABLE "expense_reports" ADD COLUMN IF NOT EXISTS "approvedAmount" DECIMAL(10,2);

-- Backfill already-approved / paid claims so pay-close has a ceiling
UPDATE "expense_reports"
SET "approvedAmount" = "amount"
WHERE "approvedAmount" IS NULL
  AND "status" IN ('PENDING_PAYMENT', 'PAID', 'APPROVED');
