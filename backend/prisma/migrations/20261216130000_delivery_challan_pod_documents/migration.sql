-- CreateTable
CREATE TABLE "delivery_challan_pod_documents" (
    "id" TEXT NOT NULL,
    "deliveryChallanId" TEXT NOT NULL,
    "filePath" TEXT NOT NULL,
    "fileName" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "delivery_challan_pod_documents_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "delivery_challan_pod_documents_deliveryChallanId_createdAt_idx" ON "delivery_challan_pod_documents"("deliveryChallanId", "createdAt");

-- AddForeignKey
ALTER TABLE "delivery_challan_pod_documents" ADD CONSTRAINT "delivery_challan_pod_documents_deliveryChallanId_fkey" FOREIGN KEY ("deliveryChallanId") REFERENCES "delivery_challans"("id") ON DELETE CASCADE ON UPDATE CASCADE;
