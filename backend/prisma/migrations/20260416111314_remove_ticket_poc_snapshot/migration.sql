/*
  Warnings:

  - You are about to drop the column `pocEmail` on the `tickets` table. All the data in the column will be lost.
  - You are about to drop the column `pocName` on the `tickets` table. All the data in the column will be lost.
  - You are about to drop the column `pocPhone` on the `tickets` table. All the data in the column will be lost.

*/
-- DropIndex
DROP INDEX "customers_companyName_idx";

-- DropIndex
DROP INDEX "customers_isActive_idx";

-- AlterTable
ALTER TABLE "tickets" DROP COLUMN "pocEmail",
DROP COLUMN "pocName",
DROP COLUMN "pocPhone";

-- CreateIndex
CREATE INDEX "customers_isActive_companyName_idx" ON "customers"("isActive", "companyName");

-- CreateIndex
CREATE INDEX "customers_pocPhone_idx" ON "customers"("pocPhone");

-- CreateIndex
CREATE INDEX "customers_pocEmail_idx" ON "customers"("pocEmail");
