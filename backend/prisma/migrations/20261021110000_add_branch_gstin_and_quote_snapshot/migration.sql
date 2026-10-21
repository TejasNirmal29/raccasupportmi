ALTER TABLE "branches"
ADD COLUMN "gstin" TEXT;

ALTER TABLE "quotations"
ADD COLUMN "companyGstin" TEXT;
