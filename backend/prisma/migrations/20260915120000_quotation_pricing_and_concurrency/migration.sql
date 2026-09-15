ALTER TABLE "quotations"
  ADD COLUMN "pricingMode" TEXT NOT NULL DEFAULT 'PER_LINE',
  ADD COLUMN "combinedProductTotal" DECIMAL(12,2);

ALTER TABLE "quotations"
  ADD CONSTRAINT "quotations_pricingMode_check"
  CHECK ("pricingMode" IN ('PER_LINE', 'TOTAL'));
