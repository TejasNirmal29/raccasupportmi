-- CreateTable
CREATE TABLE "customer_purchase_order_lines" (
    "id" TEXT NOT NULL,
    "customerPoId" TEXT NOT NULL,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "productId" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "sku" TEXT,
    "uom" TEXT,
    "hsnSac" TEXT,
    "orderedQty" DECIMAL(12,3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "customer_purchase_order_lines_pkey" PRIMARY KEY ("id")
);

-- AlterTable
ALTER TABLE "delivery_challans" ADD COLUMN "customerPoId" TEXT;

-- AlterTable
ALTER TABLE "delivery_challan_line_items" ADD COLUMN "customerPoLineId" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "customer_purchase_order_lines_customerPoId_productId_key" ON "customer_purchase_order_lines"("customerPoId", "productId");

-- CreateIndex
CREATE INDEX "customer_purchase_order_lines_customerPoId_sortOrder_idx" ON "customer_purchase_order_lines"("customerPoId", "sortOrder");

-- CreateIndex
CREATE INDEX "customer_purchase_order_lines_productId_idx" ON "customer_purchase_order_lines"("productId");

-- CreateIndex
CREATE INDEX "delivery_challans_customerPoId_idx" ON "delivery_challans"("customerPoId");

-- CreateIndex
CREATE INDEX "delivery_challan_line_items_customerPoLineId_idx" ON "delivery_challan_line_items"("customerPoLineId");

-- AddForeignKey
ALTER TABLE "customer_purchase_order_lines" ADD CONSTRAINT "customer_purchase_order_lines_customerPoId_fkey" FOREIGN KEY ("customerPoId") REFERENCES "customer_purchase_orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "customer_purchase_order_lines" ADD CONSTRAINT "customer_purchase_order_lines_productId_fkey" FOREIGN KEY ("productId") REFERENCES "products"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "delivery_challans" ADD CONSTRAINT "delivery_challans_customerPoId_fkey" FOREIGN KEY ("customerPoId") REFERENCES "customer_purchase_orders"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "delivery_challan_line_items" ADD CONSTRAINT "delivery_challan_line_items_customerPoLineId_fkey" FOREIGN KEY ("customerPoLineId") REFERENCES "customer_purchase_order_lines"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Backfill existing CustomerPurchaseOrderLine rows from active linked quotation PRODUCT lines
INSERT INTO "customer_purchase_order_lines" (
    "id",
    "customerPoId",
    "sortOrder",
    "productId",
    "description",
    "sku",
    "uom",
    "hsnSac",
    "orderedQty",
    "createdAt",
    "updatedAt"
)
SELECT
    'cpol_' || md5(cpo."id" || ':' || qli."productId"),
    cpo."id",
    MIN(qli."sortOrder"),
    qli."productId",
    (ARRAY_AGG(qli."description" ORDER BY qli."sortOrder" ASC))[1],
    (ARRAY_AGG(qli."sku" ORDER BY qli."sortOrder" ASC))[1],
    (ARRAY_AGG(qli."uom" ORDER BY qli."sortOrder" ASC))[1],
    (ARRAY_AGG(qli."hsnSac" ORDER BY qli."sortOrder" ASC))[1],
    SUM(qli."quantity"),
    CURRENT_TIMESTAMP,
    CURRENT_TIMESTAMP
FROM "customer_purchase_orders" cpo
JOIN "quotations" q ON q."id" = cpo."quotationId"
JOIN "quotation_line_items" qli ON qli."quotationId" = q."id"
WHERE cpo."isDeleted" = false
  AND cpo."quotationId" IS NOT NULL
  AND q."isDeleted" = false
  AND qli."lineType" = 'PRODUCT'
  AND qli."productId" IS NOT NULL
GROUP BY cpo."id", qli."productId"
ON CONFLICT ("customerPoId", "productId") DO NOTHING;

-- Backfill DeliveryChallan.customerPoId only where customerPoNumber + customerId + branchId matches exactly one nondeleted CustomerPurchaseOrder,
-- the DC has at least one line, every line has a non-null productId, there are no duplicate productIds in that DC,
-- and every productId maps to exactly one line in that PO.
WITH matched_pos AS (
    SELECT
        TRIM("poNumber") AS norm_po_number,
        "customerId",
        "branchId",
        MIN("id") AS po_id
    FROM "customer_purchase_orders"
    WHERE TRIM("poNumber") <> ''
    GROUP BY TRIM("poNumber"), "customerId", "branchId"
    HAVING COUNT(*) = 1
       AND BOOL_AND("isDeleted" = false)
),
eligible_dcs AS (
    SELECT
        dc."id" AS dc_id,
        mp.po_id
    FROM "delivery_challans" dc
    JOIN matched_pos mp
      ON TRIM(dc."customerPoNumber") = mp.norm_po_number
     AND dc."customerId" = mp."customerId"
     AND dc."branchId" = mp."branchId"
    WHERE dc."customerPoId" IS NULL
      AND dc."isDeleted" = false
      AND dc."customerPoNumber" IS NOT NULL
      AND EXISTS (
          SELECT 1
          FROM "delivery_challan_line_items" dcli
          WHERE dcli."deliveryChallanId" = dc."id"
      )
      AND NOT EXISTS (
          SELECT 1
          FROM "delivery_challan_line_items" dcli
          WHERE dcli."deliveryChallanId" = dc."id"
            AND dcli."productId" IS NULL
      )
      AND NOT EXISTS (
          SELECT 1
          FROM "delivery_challan_line_items" dcli
          WHERE dcli."deliveryChallanId" = dc."id"
          GROUP BY dcli."productId"
          HAVING COUNT(*) > 1
      )
      AND NOT EXISTS (
          SELECT 1
          FROM "delivery_challan_line_items" dcli
          WHERE dcli."deliveryChallanId" = dc."id"
            AND (
                SELECT COUNT(*)
                FROM "customer_purchase_order_lines" cpol
                WHERE cpol."customerPoId" = mp.po_id
                  AND cpol."productId" = dcli."productId"
            ) <> 1
      )
)
UPDATE "delivery_challans" dc
SET "customerPoId" = ed.po_id
FROM eligible_dcs ed
WHERE dc."id" = ed.dc_id;

-- Backfill DeliveryChallanLineItem.customerPoLineId where DC is linked and productId matches a PO line
UPDATE "delivery_challan_line_items" dcli
SET "customerPoLineId" = cpol."id"
FROM "delivery_challans" dc
JOIN "customer_purchase_order_lines" cpol ON cpol."customerPoId" = dc."customerPoId"
WHERE dcli."deliveryChallanId" = dc."id"
  AND dc."customerPoId" IS NOT NULL
  AND dcli."customerPoLineId" IS NULL
  AND dcli."productId" IS NOT NULL
  AND dcli."productId" = cpol."productId";
