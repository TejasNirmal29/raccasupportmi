-- Quotation follow-up workflow + SKU/Disc default OFF

DO $$ BEGIN
  CREATE TYPE "QuotationCloseReason" AS ENUM (
    'REQUIREMENT_CLOSED',
    'CUSTOMER_CHANGED_MIND',
    'OTHER'
  );
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

ALTER TYPE "QuotationStatus" ADD VALUE IF NOT EXISTS 'CLOSED';

ALTER TABLE "quotations"
  ADD COLUMN IF NOT EXISTS "completedAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "nextFollowUpAt" DATE,
  ADD COLUMN IF NOT EXISTS "closeReason" "QuotationCloseReason",
  ADD COLUMN IF NOT EXISTS "closeReasonNote" TEXT,
  ADD COLUMN IF NOT EXISTS "closedAt" TIMESTAMP(3);

ALTER TABLE "quotations"
  ALTER COLUMN "showSkuHsn" SET DEFAULT false,
  ALTER COLUMN "showDiscount" SET DEFAULT false;

ALTER TABLE "quotation_settings"
  ALTER COLUMN "showSkuHsn" SET DEFAULT false,
  ALTER COLUMN "showDiscount" SET DEFAULT false;

CREATE INDEX IF NOT EXISTS "quotations_nextFollowUpAt_idx"
  ON "quotations" ("nextFollowUpAt");

-- Backfill follow-up for quotes already completed.
-- Uses org followUpDaysAfterComplete from quotation_settings.notificationSettings (default 2).
UPDATE "quotations" q
SET
  "completedAt" = COALESCE(q."sentAt", q."updatedAt"),
  "nextFollowUpAt" = (
    COALESCE(q."sentAt", q."updatedAt")::date
    + (
      COALESCE(
        NULLIF(qs."notificationSettings"->>'followUpDaysAfterComplete', '')::int,
        NULLIF(qs."notificationSettings"->>'followUpDaysAfterCreate', '')::int,
        2
      ) || ' days'
    )::interval
  )::date
FROM "quotation_settings" qs
WHERE qs.id = 'default'
  AND q."status" IN ('SENT', 'ACCEPTED')
  AND q."closeReason" IS NULL
  AND q."nextFollowUpAt" IS NULL;
