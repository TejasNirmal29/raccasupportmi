-- AlterEnum
ALTER TYPE "AuditAction" ADD VALUE 'DELIVERY_CHALLAN_SETTINGS_UPDATED';

-- CreateTable
CREATE TABLE "delivery_challan_settings" (
    "id" TEXT NOT NULL DEFAULT 'default',
    "defaultRemark" "DeliveryChallanRemark" NOT NULL DEFAULT 'REGULAR_SALES',
    "defaultAddWarranty" BOOLEAN NOT NULL DEFAULT false,
    "defaultUom" TEXT DEFAULT 'No.',
    "defaultTransportMode" TEXT,
    "acknowledgmentText" TEXT,
    "defaultSignatoryName" TEXT,
    "defaultSignatoryImagePath" TEXT,
    "letterheadPath" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "delivery_challan_settings_pkey" PRIMARY KEY ("id")
);
