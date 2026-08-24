-- CreateEnum
CREATE TYPE "DeliveryChallanStatus" AS ENUM ('DRAFT', 'DISPATCHED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "DeliveryChallanRemark" AS ENUM ('REGULAR_SALES', 'DEMO', 'RETURN', 'REPLACEMENT', 'OTHERS');

-- CreateEnum
CREATE TYPE "DeliveryChallanSignatoryMode" AS ENUM ('EMPTY', 'IMAGE');

-- AlterEnum
ALTER TYPE "AppModule" ADD VALUE 'DELIVERY_CHALLANS';

-- AlterEnum
ALTER TYPE "AuditAction" ADD VALUE 'DELIVERY_CHALLAN_CREATED';
ALTER TYPE "AuditAction" ADD VALUE 'DELIVERY_CHALLAN_UPDATED';
ALTER TYPE "AuditAction" ADD VALUE 'DELIVERY_CHALLAN_DELETED';
ALTER TYPE "AuditAction" ADD VALUE 'DELIVERY_CHALLAN_DISPATCHED';
ALTER TYPE "AuditAction" ADD VALUE 'DELIVERY_CHALLAN_CANCELLED';

-- CreateTable
CREATE TABLE "delivery_challans" (
    "id" TEXT NOT NULL,
    "dcNo" TEXT NOT NULL,
    "branchId" TEXT NOT NULL,
    "customerId" TEXT NOT NULL,
    "status" "DeliveryChallanStatus" NOT NULL DEFAULT 'DRAFT',
    "challanDate" DATE NOT NULL,
    "customerPoNumber" TEXT,
    "customerPoDate" DATE,
    "transportMode" TEXT,
    "shippingCompanyName" TEXT,
    "shippingContactName" TEXT,
    "shippingPhone" TEXT,
    "shippingAddress" TEXT,
    "shippingCity" TEXT,
    "shippingState" TEXT,
    "shippingPincode" TEXT,
    "shippingGstNumber" TEXT,
    "addWarranty" BOOLEAN NOT NULL DEFAULT false,
    "totalAmount" DECIMAL(12,2),
    "notes" TEXT,
    "signatoryMode" "DeliveryChallanSignatoryMode" NOT NULL DEFAULT 'EMPTY',
    "signatoryName" TEXT,
    "signatoryImagePath" TEXT,
    "isDeleted" BOOLEAN NOT NULL DEFAULT false,
    "deletedAt" TIMESTAMP(3),
    "createdByUserId" TEXT,
    "dispatchedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "delivery_challans_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "delivery_challan_line_items" (
    "id" TEXT NOT NULL,
    "deliveryChallanId" TEXT NOT NULL,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "description" TEXT NOT NULL,
    "sku" TEXT,
    "uom" TEXT,
    "hsnSac" TEXT,
    "quantity" DECIMAL(12,3) NOT NULL,
    "unitPrice" DECIMAL(12,2),
    "remark" "DeliveryChallanRemark" NOT NULL DEFAULT 'REGULAR_SALES',
    "remarkOther" TEXT,
    "productId" TEXT,

    CONSTRAINT "delivery_challan_line_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "delivery_challan_line_serials" (
    "id" TEXT NOT NULL,
    "lineItemId" TEXT NOT NULL,
    "inventorySerialId" TEXT,
    "serialNumber" TEXT NOT NULL,

    CONSTRAINT "delivery_challan_line_serials_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "delivery_challans_dcNo_key" ON "delivery_challans"("dcNo");

-- CreateIndex
CREATE INDEX "delivery_challans_customerId_idx" ON "delivery_challans"("customerId");

-- CreateIndex
CREATE INDEX "delivery_challans_isDeleted_idx" ON "delivery_challans"("isDeleted");

-- CreateIndex
CREATE INDEX "delivery_challans_isDeleted_branchId_status_challanDate_idx" ON "delivery_challans"("isDeleted", "branchId", "status", "challanDate");

-- CreateIndex
CREATE INDEX "delivery_challans_branchId_status_challanDate_idx" ON "delivery_challans"("branchId", "status", "challanDate");

-- CreateIndex
CREATE INDEX "delivery_challans_branchId_createdAt_idx" ON "delivery_challans"("branchId", "createdAt" DESC);

-- CreateIndex
CREATE INDEX "delivery_challan_line_items_deliveryChallanId_sortOrder_idx" ON "delivery_challan_line_items"("deliveryChallanId", "sortOrder");

-- CreateIndex
CREATE INDEX "delivery_challan_line_items_productId_idx" ON "delivery_challan_line_items"("productId");

-- CreateIndex
CREATE INDEX "delivery_challan_line_serials_lineItemId_idx" ON "delivery_challan_line_serials"("lineItemId");

-- CreateIndex
CREATE INDEX "delivery_challan_line_serials_inventorySerialId_idx" ON "delivery_challan_line_serials"("inventorySerialId");

-- CreateIndex
CREATE INDEX "delivery_challan_line_serials_serialNumber_idx" ON "delivery_challan_line_serials"("serialNumber");

-- AddForeignKey
ALTER TABLE "delivery_challans" ADD CONSTRAINT "delivery_challans_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "branches"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "delivery_challans" ADD CONSTRAINT "delivery_challans_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "customers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "delivery_challans" ADD CONSTRAINT "delivery_challans_createdByUserId_fkey" FOREIGN KEY ("createdByUserId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "delivery_challan_line_items" ADD CONSTRAINT "delivery_challan_line_items_deliveryChallanId_fkey" FOREIGN KEY ("deliveryChallanId") REFERENCES "delivery_challans"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "delivery_challan_line_items" ADD CONSTRAINT "delivery_challan_line_items_productId_fkey" FOREIGN KEY ("productId") REFERENCES "products"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "delivery_challan_line_serials" ADD CONSTRAINT "delivery_challan_line_serials_lineItemId_fkey" FOREIGN KEY ("lineItemId") REFERENCES "delivery_challan_line_items"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "delivery_challan_line_serials" ADD CONSTRAINT "delivery_challan_line_serials_inventorySerialId_fkey" FOREIGN KEY ("inventorySerialId") REFERENCES "inventory_item_serials"("id") ON DELETE SET NULL ON UPDATE CASCADE;
