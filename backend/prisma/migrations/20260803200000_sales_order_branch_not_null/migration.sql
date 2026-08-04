-- Backfill SalesOrder.branchId from quotation or default Main, then NOT NULL
UPDATE "sales_orders" so
SET "branchId" = q."branchId"
FROM "quotations" q
WHERE so."quotationId" = q.id
  AND so."branchId" IS NULL
  AND q."branchId" IS NOT NULL;

UPDATE "sales_orders" so
SET "branchId" = 'branch_main_default'
WHERE so."branchId" IS NULL
  AND EXISTS (SELECT 1 FROM "branches" b WHERE b.id = 'branch_main_default');

UPDATE "sales_orders" so
SET "branchId" = (SELECT b.id FROM "branches" b WHERE b."isDefault" = true LIMIT 1)
WHERE so."branchId" IS NULL;

-- Fail closed if any remain null (should not happen after Main seed)
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM "sales_orders" WHERE "branchId" IS NULL) THEN
    RAISE EXCEPTION 'sales_orders.branchId still null after backfill';
  END IF;
END $$;

ALTER TABLE "sales_orders" ALTER COLUMN "branchId" SET NOT NULL;
