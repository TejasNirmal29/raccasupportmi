ALTER TABLE "products"
ALTER COLUMN "defaultGstRate" SET DEFAULT 18;

UPDATE "products"
SET "defaultGstRate" = 18
WHERE "defaultGstRate" IS NULL;
