-- AlterTable
ALTER TABLE "customer_purchase_orders" ADD COLUMN     "createdByTechId" TEXT;

-- CreateIndex
CREATE INDEX "customer_purchase_orders_createdByTechId_idx" ON "customer_purchase_orders"("createdByTechId");

-- AddForeignKey
ALTER TABLE "customer_purchase_orders" ADD CONSTRAINT "customer_purchase_orders_createdByTechId_fkey" FOREIGN KEY ("createdByTechId") REFERENCES "technicians"("id") ON DELETE SET NULL ON UPDATE CASCADE;
