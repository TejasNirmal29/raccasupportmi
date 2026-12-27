-- Add independent Vendor PO terms defaults/presets and per-PO termsCategory
ALTER TABLE "quotation_settings"
  ADD COLUMN IF NOT EXISTS "poDefaultTerms" TEXT,
  ADD COLUMN IF NOT EXISTS "poTermsPresets" JSONB;

ALTER TABLE "purchase_orders"
  ADD COLUMN IF NOT EXISTS "termsCategory" TEXT;
