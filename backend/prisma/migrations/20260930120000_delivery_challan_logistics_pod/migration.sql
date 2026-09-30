CREATE TYPE "DeliveryChallanPodStatus" AS ENUM ('PENDING', 'RECEIVED');

ALTER TABLE "delivery_challans"
  ADD COLUMN "dispatchDate" DATE,
  ADD COLUMN "courierCompany" TEXT,
  ADD COLUMN "courierOtherName" TEXT,
  ADD COLUMN "docketNumber" TEXT,
  ADD COLUMN "trackingLink" TEXT,
  ADD COLUMN "podDueDate" DATE,
  ADD COLUMN "podStatus" "DeliveryChallanPodStatus",
  ADD COLUMN "podReceivedAt" TIMESTAMP(3);

CREATE INDEX "delivery_challans_podStatus_podDueDate_idx"
  ON "delivery_challans"("podStatus", "podDueDate");
