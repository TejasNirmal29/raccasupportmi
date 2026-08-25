-- Optional quotation table columns (SKU/HSN, Per/UOM, Disc %) with per-quote snapshot.

ALTER TABLE "quotation_settings"
  ADD COLUMN IF NOT EXISTS "showSkuHsn" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS "showUom" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS "showDiscount" BOOLEAN NOT NULL DEFAULT true;

ALTER TABLE "quotations"
  ADD COLUMN IF NOT EXISTS "showSkuHsn" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS "showUom" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS "showDiscount" BOOLEAN NOT NULL DEFAULT true;
