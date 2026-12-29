-- CreateEnum
CREATE TYPE "QuotationVersionChangeType" AS ENUM ('CREATE', 'UPDATE', 'REVISE', 'BACKFILL');

-- CreateTable
CREATE TABLE "quotation_versions" (
    "id" TEXT NOT NULL,
    "quotationId" TEXT NOT NULL,
    "versionNumber" INTEGER NOT NULL,
    "changeType" "QuotationVersionChangeType" NOT NULL,
    "summary" TEXT,
    "snapshot" JSONB NOT NULL,
    "changedByUserId" TEXT,
    "changedByTechId" TEXT,
    "changedByName" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "quotation_versions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "quotation_buyback_events" (
    "id" TEXT NOT NULL,
    "quotationId" TEXT NOT NULL,
    "buybackItemId" TEXT,
    "productName" TEXT NOT NULL,
    "fromStatus" "BuybackCollectionStatus",
    "toStatus" "BuybackCollectionStatus" NOT NULL,
    "actorUserId" TEXT,
    "actorTechId" TEXT,
    "actorName" TEXT,
    "isBaseline" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "quotation_buyback_events_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "quotation_versions_quotationId_versionNumber_idx" ON "quotation_versions"("quotationId", "versionNumber" DESC);

-- CreateIndex
CREATE INDEX "quotation_versions_quotationId_createdAt_idx" ON "quotation_versions"("quotationId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "quotation_versions_quotationId_versionNumber_key" ON "quotation_versions"("quotationId", "versionNumber");

-- CreateIndex
CREATE INDEX "quotation_buyback_events_quotationId_createdAt_idx" ON "quotation_buyback_events"("quotationId", "createdAt");

-- AddForeignKey
ALTER TABLE "quotation_versions" ADD CONSTRAINT "quotation_versions_quotationId_fkey" FOREIGN KEY ("quotationId") REFERENCES "quotations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "quotation_buyback_events" ADD CONSTRAINT "quotation_buyback_events_quotationId_fkey" FOREIGN KEY ("quotationId") REFERENCES "quotations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Backfill existing quotations with a rollout-time BACKFILL snapshot (capture timestamp = NOW(), never backdated to createdAt)
INSERT INTO "quotation_versions" (
    "id",
    "quotationId",
    "versionNumber",
    "changeType",
    "summary",
    "snapshot",
    "changedByUserId",
    "changedByTechId",
    "changedByName",
    "createdAt"
)
SELECT
    'qv_bf_' || q."id",
    q."id",
    1,
    'BACKFILL'::"QuotationVersionChangeType",
    'Current-state snapshot captured at version history rollout',
    jsonb_build_object(
        'header', jsonb_build_object(
            'quoteNo', q."quoteNo",
            'customerId', q."customerId",
            'branchId', q."branchId",
            'status', q."status",
            'issueDate', q."issueDate",
            'validUntil', q."validUntil",
            'placeOfSupply', q."placeOfSupply",
            'isInterState', q."isInterState",
            'gstEnabled', q."gstEnabled",
            'showSkuHsn', q."showSkuHsn",
            'showUom', q."showUom",
            'showDiscount', q."showDiscount",
            'pricingMode', q."pricingMode",
            'combinedProductTotal', q."combinedProductTotal",
            'companyGstState', q."companyGstState",
            'companyGstin', q."companyGstin",
            'billingCompanyName', q."billingCompanyName",
            'billingContactName', q."billingContactName",
            'billingPhone', q."billingPhone",
            'billingAddress', q."billingAddress",
            'billingCity', q."billingCity",
            'billingState', q."billingState",
            'billingPincode', q."billingPincode",
            'billingGstNumber', q."billingGstNumber",
            'shippingSameAsBilling', q."shippingSameAsBilling",
            'shippingCompanyName', q."shippingCompanyName",
            'shippingContactName', q."shippingContactName",
            'shippingPhone', q."shippingPhone",
            'shippingAddress', q."shippingAddress",
            'shippingCity', q."shippingCity",
            'shippingState', q."shippingState",
            'shippingPincode', q."shippingPincode",
            'shippingGstNumber', q."shippingGstNumber",
            'terms', q."terms",
            'termsCategory', q."termsCategory",
            'notes', q."notes",
            'fromName', q."fromName",
            'fromTitle', q."fromTitle",
            'fromPhone', q."fromPhone",
            'fromEmail', q."fromEmail",
            'referenceNo', q."referenceNo",
            'currency', q."currency",
            'salespersonUserId', q."salespersonUserId",
            'revisedFromId', q."revisedFromId"
        ),
        'totals', jsonb_build_object(
            'subtotal', q."subtotal",
            'discountTotal', q."discountTotal",
            'cgstAmount', q."cgstAmount",
            'sgstAmount', q."sgstAmount",
            'igstAmount', q."igstAmount",
            'taxTotal', q."taxTotal",
            'grandTotal', q."grandTotal",
            'buybackTotal', q."buybackTotal",
            'payableAmount', q."payableAmount"
        ),
        'lineItems', COALESCE((
            SELECT jsonb_agg(
                jsonb_build_object(
                    'id', li."id",
                    'sortOrder', li."sortOrder",
                    'lineType', li."lineType",
                    'productId', li."productId",
                    'description', li."description",
                    'sku', li."sku",
                    'hsnSac', li."hsnSac",
                    'uom', li."uom",
                    'quantity', li."quantity",
                    'unitPrice', li."unitPrice",
                    'purchasePrice', li."purchasePrice",
                    'discountPercent', li."discountPercent",
                    'taxableAmount', li."taxableAmount",
                    'gstRate', li."gstRate",
                    'cgst', li."cgst",
                    'sgst', li."sgst",
                    'igst', li."igst",
                    'lineTotal', li."lineTotal",
                    'warrantyMonths', li."warrantyMonths",
                    'warrantyNotes', li."warrantyNotes",
                    'internalNote', li."internalNote"
                ) ORDER BY li."sortOrder" ASC
            )
            FROM "quotation_line_items" li
            WHERE li."quotationId" = q."id"
        ), '[]'::jsonb),
        'buybacks', COALESCE((
            SELECT jsonb_agg(
                jsonb_build_object(
                    'id', b."id",
                    'sortOrder', b."sortOrder",
                    'productId', b."productId",
                    'productName', b."productName",
                    'sku', b."sku",
                    'quantity', b."quantity",
                    'totalCost', b."totalCost",
                    'remarks', b."remarks",
                    'collectionStatus', b."collectionStatus"
                ) ORDER BY b."sortOrder" ASC
            )
            FROM "quotation_buyback_items" b
            WHERE b."quotationId" = q."id"
        ), '[]'::jsonb)
    ),
    NULL,
    NULL,
    'System (rollout backfill)',
    NOW()
FROM "quotations" q;

-- Backfill baseline buyback collection events for items currently COLLECTED
INSERT INTO "quotation_buyback_events" (
    "id",
    "quotationId",
    "buybackItemId",
    "productName",
    "fromStatus",
    "toStatus",
    "actorUserId",
    "actorTechId",
    "actorName",
    "isBaseline",
    "createdAt"
)
SELECT
    'qbe_bf_' || b."id",
    b."quotationId",
    b."id",
    b."productName",
    NULL,
    'COLLECTED'::"BuybackCollectionStatus",
    b."collectedByUserId",
    b."collectedByTechId",
    u."name",
    TRUE,
    COALESCE(b."collectedAt", NOW())
FROM "quotation_buyback_items" b
LEFT JOIN "users" u ON u."id" = b."collectedByUserId"
WHERE b."collectionStatus" = 'COLLECTED'::"BuybackCollectionStatus";
