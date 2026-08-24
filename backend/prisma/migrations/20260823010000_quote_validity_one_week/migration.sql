-- Default quote validity: 1 week
ALTER TABLE "quotation_settings"
  ALTER COLUMN "defaultValidityDays" SET DEFAULT 7;

-- Align existing org settings still on the old 30-day default
UPDATE "quotation_settings"
SET "defaultValidityDays" = 7
WHERE "id" = 'default' AND "defaultValidityDays" = 30;
