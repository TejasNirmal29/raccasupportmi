-- Internal-only quotation line fields (excluded from customer PDF/Excel)
ALTER TABLE "quotation_line_items"
  ADD COLUMN IF NOT EXISTS "purchasePrice" DECIMAL(12, 2),
  ADD COLUMN IF NOT EXISTS "internalNote" TEXT;
