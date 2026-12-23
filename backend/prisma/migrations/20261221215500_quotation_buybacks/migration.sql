-- CreateEnum
CREATE TYPE "BuybackCollectionStatus" AS ENUM ('PENDING', 'COLLECTED');

-- AlterTable
ALTER TABLE "quotations"
  ADD COLUMN "buybackTotal" DECIMAL(12,2) NOT NULL DEFAULT 0,
  ADD COLUMN "payableAmount" DECIMAL(12,2) NOT NULL DEFAULT 0,
  ADD COLUMN "revisedFromId" TEXT;

-- Backfill payableAmount for existing quotations
UPDATE "quotations" SET "payableAmount" = "grandTotal" WHERE "payableAmount" = 0;

-- AlterTable
ALTER TABLE "customer_purchase_orders"
  ADD COLUMN "buybackCredit" DECIMAL(12,2) NOT NULL DEFAULT 0,
  ADD COLUMN "invoiceTotalSnapshot" DECIMAL(12,2),
  ADD COLUMN "payableAmountSnapshot" DECIMAL(12,2),
  ADD COLUMN "revisedFromId" TEXT;

-- CreateTable
CREATE TABLE "quotation_buyback_items" (
    "id" TEXT NOT NULL,
    "quotationId" TEXT NOT NULL,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "productId" TEXT,
    "productName" TEXT NOT NULL,
    "sku" TEXT,
    "quantity" DECIMAL(12,3) NOT NULL DEFAULT 1,
    "totalCost" DECIMAL(12,2) NOT NULL,
    "remarks" TEXT,
    "collectionStatus" "BuybackCollectionStatus" NOT NULL DEFAULT 'PENDING',
    "collectedAt" TIMESTAMP(3),
    "collectedByUserId" TEXT,
    "collectedByTechId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "quotation_buyback_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "quotation_buyback_allocations" (
    "id" TEXT NOT NULL,
    "quotationId" TEXT NOT NULL,
    "customerPoId" TEXT NOT NULL,
    "allocatedAmount" DECIMAL(12,2) NOT NULL,
    "allocatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "allocatedByUserId" TEXT,
    "allocatedByTechId" TEXT,

    CONSTRAINT "quotation_buyback_allocations_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "quotation_buyback_items_quotationId_idx" ON "quotation_buyback_items"("quotationId");

-- CreateIndex
CREATE INDEX "quotation_buyback_items_productId_idx" ON "quotation_buyback_items"("productId");

-- CreateIndex
CREATE UNIQUE INDEX "quotation_buyback_allocations_quotationId_key" ON "quotation_buyback_allocations"("quotationId");

-- CreateIndex
CREATE UNIQUE INDEX "quotation_buyback_allocations_customerPoId_key" ON "quotation_buyback_allocations"("customerPoId");

-- AddForeignKey
ALTER TABLE "quotations" ADD CONSTRAINT "quotations_revisedFromId_fkey" FOREIGN KEY ("revisedFromId") REFERENCES "quotations"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "customer_purchase_orders" ADD CONSTRAINT "customer_purchase_orders_revisedFromId_fkey" FOREIGN KEY ("revisedFromId") REFERENCES "customer_purchase_orders"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "quotation_buyback_items" ADD CONSTRAINT "quotation_buyback_items_quotationId_fkey" FOREIGN KEY ("quotationId") REFERENCES "quotations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "quotation_buyback_items" ADD CONSTRAINT "quotation_buyback_items_productId_fkey" FOREIGN KEY ("productId") REFERENCES "products"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "quotation_buyback_items" ADD CONSTRAINT "quotation_buyback_items_collectedByUserId_fkey" FOREIGN KEY ("collectedByUserId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "quotation_buyback_allocations" ADD CONSTRAINT "quotation_buyback_allocations_quotationId_fkey" FOREIGN KEY ("quotationId") REFERENCES "quotations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "quotation_buyback_allocations" ADD CONSTRAINT "quotation_buyback_allocations_customerPoId_fkey" FOREIGN KEY ("customerPoId") REFERENCES "customer_purchase_orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;
