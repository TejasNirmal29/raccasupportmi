-- Add rootQuotationId to quotation_buyback_allocations to enforce one-time buyback allocation across the entire quotation revision family
ALTER TABLE "quotation_buyback_allocations" ADD COLUMN "rootQuotationId" TEXT;

WITH RECURSIVE quote_roots AS (
  SELECT id, id AS root_id, "revisedFromId"
  FROM "quotations"
  WHERE "revisedFromId" IS NULL
  UNION ALL
  SELECT q.id, qr.root_id, q."revisedFromId"
  FROM "quotations" q
  JOIN quote_roots qr ON q."revisedFromId" = qr.id
)
UPDATE "quotation_buyback_allocations" qba
SET "rootQuotationId" = qr.root_id
FROM quote_roots qr
WHERE qba."quotationId" = qr.id
  AND qba."rootQuotationId" IS NULL;

UPDATE "quotation_buyback_allocations"
SET "rootQuotationId" = "quotationId"
WHERE "rootQuotationId" IS NULL;

ALTER TABLE "quotation_buyback_allocations" ALTER COLUMN "rootQuotationId" SET NOT NULL;

CREATE UNIQUE INDEX "quotation_buyback_allocations_rootQuotationId_key" ON "quotation_buyback_allocations"("rootQuotationId");
