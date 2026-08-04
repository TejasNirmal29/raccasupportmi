-- Branch-wise architecture: branches, memberships, branch FKs, inventory, vendors, POs

-- Enums
CREATE TYPE "InventorySerialStatus" AS ENUM ('IN_STOCK', 'SOLD', 'RETIRED');
CREATE TYPE "InventoryMovementType" AS ENUM ('ADD', 'SUBTRACT', 'SALE', 'ADJUST');
CREATE TYPE "PurchaseOrderStatus" AS ENUM ('DRAFT', 'SENT', 'ACCEPTED', 'REJECTED', 'EXPIRED');
CREATE TYPE "PurchaseOrderLineType" AS ENUM ('PRODUCT', 'CONFIG');

ALTER TYPE "AuditAction" ADD VALUE IF NOT EXISTS 'INVENTORY_ITEM_CREATED';
ALTER TYPE "AuditAction" ADD VALUE IF NOT EXISTS 'INVENTORY_ITEM_UPDATED';
ALTER TYPE "AuditAction" ADD VALUE IF NOT EXISTS 'INVENTORY_ITEM_DELETED';
ALTER TYPE "AuditAction" ADD VALUE IF NOT EXISTS 'INVENTORY_SERIAL_ADDED';
ALTER TYPE "AuditAction" ADD VALUE IF NOT EXISTS 'INVENTORY_SERIAL_DELETED';
ALTER TYPE "AuditAction" ADD VALUE IF NOT EXISTS 'INVENTORY_STOCK_ADDED';
ALTER TYPE "AuditAction" ADD VALUE IF NOT EXISTS 'INVENTORY_STOCK_SUBTRACTED';
ALTER TYPE "AuditAction" ADD VALUE IF NOT EXISTS 'INVENTORY_SALE_REGISTERED';
ALTER TYPE "AuditAction" ADD VALUE IF NOT EXISTS 'PURCHASE_ORDER_CREATED';
ALTER TYPE "AuditAction" ADD VALUE IF NOT EXISTS 'PURCHASE_ORDER_UPDATED';
ALTER TYPE "AuditAction" ADD VALUE IF NOT EXISTS 'PURCHASE_ORDER_DELETED';
ALTER TYPE "AuditAction" ADD VALUE IF NOT EXISTS 'PURCHASE_ORDER_SUBMITTED';
ALTER TYPE "AuditAction" ADD VALUE IF NOT EXISTS 'PURCHASE_ORDER_APPROVED';
ALTER TYPE "AuditAction" ADD VALUE IF NOT EXISTS 'PURCHASE_ORDER_REJECTED';
ALTER TYPE "AuditAction" ADD VALUE IF NOT EXISTS 'BRANCH_CREATED';
ALTER TYPE "AuditAction" ADD VALUE IF NOT EXISTS 'BRANCH_UPDATED';
ALTER TYPE "AuditAction" ADD VALUE IF NOT EXISTS 'BRANCH_DELETED';

-- Branches
CREATE TABLE "branches" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "city" TEXT,
    "address" TEXT,
    "phone" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "isDefault" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "branches_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "branches_code_key" ON "branches"("code");
CREATE INDEX "branches_isActive_idx" ON "branches"("isActive");
CREATE INDEX "branches_isDefault_idx" ON "branches"("isDefault");

CREATE TABLE "user_branches" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "branchId" TEXT NOT NULL,
    "isPrimary" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "user_branches_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "user_branches_userId_branchId_key" ON "user_branches"("userId", "branchId");
CREATE INDEX "user_branches_userId_idx" ON "user_branches"("userId");
CREATE INDEX "user_branches_branchId_idx" ON "user_branches"("branchId");

CREATE TABLE "technician_branches" (
    "id" TEXT NOT NULL,
    "technicianId" TEXT NOT NULL,
    "branchId" TEXT NOT NULL,
    "isPrimary" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "technician_branches_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "technician_branches_technicianId_branchId_key" ON "technician_branches"("technicianId", "branchId");
CREATE INDEX "technician_branches_technicianId_idx" ON "technician_branches"("technicianId");
CREATE INDEX "technician_branches_branchId_idx" ON "technician_branches"("branchId");

ALTER TABLE "users" ADD COLUMN "canViewAllBranches" BOOLEAN NOT NULL DEFAULT false;

-- Expand: nullable branch FKs on existing facts
ALTER TABLE "tickets" ADD COLUMN "branchId" TEXT;
ALTER TABLE "quotations" ADD COLUMN "branchId" TEXT;
ALTER TABLE "expense_reports" ADD COLUMN "branchId" TEXT;
ALTER TABLE "clock_logs" ADD COLUMN "branchId" TEXT;
ALTER TABLE "customers" ADD COLUMN "homeBranchId" TEXT;
ALTER TABLE "sales_orders" ADD COLUMN "branchId" TEXT;
ALTER TABLE "warranties" ADD COLUMN "inventorySerialId" TEXT;

-- Seed default Main branch
INSERT INTO "branches" ("id", "name", "code", "city", "isActive", "isDefault", "createdAt", "updatedAt")
VALUES ('branch_main_default', 'Main', 'MAIN', NULL, true, true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP);

-- Backfill facts → Main
UPDATE "tickets" SET "branchId" = 'branch_main_default' WHERE "branchId" IS NULL;
UPDATE "quotations" SET "branchId" = 'branch_main_default' WHERE "branchId" IS NULL;
UPDATE "expense_reports" SET "branchId" = 'branch_main_default' WHERE "branchId" IS NULL;
UPDATE "clock_logs" SET "branchId" = 'branch_main_default' WHERE "branchId" IS NULL;
UPDATE "customers" SET "homeBranchId" = 'branch_main_default' WHERE "homeBranchId" IS NULL;
UPDATE "sales_orders" SET "branchId" = 'branch_main_default' WHERE "branchId" IS NULL;

-- Memberships: all users → Main primary; system admins get view-all
INSERT INTO "user_branches" ("id", "userId", "branchId", "isPrimary", "createdAt")
SELECT 'ub_' || u."id", u."id", 'branch_main_default', true, CURRENT_TIMESTAMP
FROM "users" u
WHERE NOT EXISTS (
  SELECT 1 FROM "user_branches" ub WHERE ub."userId" = u."id" AND ub."branchId" = 'branch_main_default'
);

UPDATE "users" SET "canViewAllBranches" = true WHERE "isSystemAdmin" = true;

INSERT INTO "technician_branches" ("id", "technicianId", "branchId", "isPrimary", "createdAt")
SELECT 'tb_' || t."id", t."id", 'branch_main_default', true, CURRENT_TIMESTAMP
FROM "technicians" t
WHERE NOT EXISTS (
  SELECT 1 FROM "technician_branches" tb WHERE tb."technicianId" = t."id" AND tb."branchId" = 'branch_main_default'
);

-- Constrain NOT NULL on operational facts
ALTER TABLE "tickets" ALTER COLUMN "branchId" SET NOT NULL;
ALTER TABLE "quotations" ALTER COLUMN "branchId" SET NOT NULL;
ALTER TABLE "expense_reports" ALTER COLUMN "branchId" SET NOT NULL;
ALTER TABLE "clock_logs" ALTER COLUMN "branchId" SET NOT NULL;

-- FKs for memberships + facts
ALTER TABLE "user_branches" ADD CONSTRAINT "user_branches_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "user_branches" ADD CONSTRAINT "user_branches_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "branches"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "technician_branches" ADD CONSTRAINT "technician_branches_technicianId_fkey" FOREIGN KEY ("technicianId") REFERENCES "technicians"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "technician_branches" ADD CONSTRAINT "technician_branches_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "branches"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "tickets" ADD CONSTRAINT "tickets_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "branches"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "quotations" ADD CONSTRAINT "quotations_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "branches"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "expense_reports" ADD CONSTRAINT "expense_reports_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "branches"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "clock_logs" ADD CONSTRAINT "clock_logs_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "branches"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "customers" ADD CONSTRAINT "customers_homeBranchId_fkey" FOREIGN KEY ("homeBranchId") REFERENCES "branches"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "sales_orders" ADD CONSTRAINT "sales_orders_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "branches"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE INDEX "tickets_branchId_createdAt_idx" ON "tickets"("branchId", "createdAt" DESC);
CREATE INDEX "tickets_branchId_status_createdAt_idx" ON "tickets"("branchId", "status", "createdAt" DESC);
CREATE INDEX "quotations_branchId_createdAt_idx" ON "quotations"("branchId", "createdAt" DESC);
CREATE INDEX "quotations_branchId_status_createdAt_idx" ON "quotations"("branchId", "status", "createdAt" DESC);
CREATE INDEX "expense_reports_branchId_createdAt_idx" ON "expense_reports"("branchId", "createdAt" DESC);
CREATE INDEX "expense_reports_branchId_status_createdAt_idx" ON "expense_reports"("branchId", "status", "createdAt" DESC);
CREATE INDEX "clock_logs_branchId_date_idx" ON "clock_logs"("branchId", "date");
CREATE INDEX "customers_homeBranchId_idx" ON "customers"("homeBranchId");
CREATE INDEX "sales_orders_branchId_idx" ON "sales_orders"("branchId");

-- Inventory
CREATE TABLE "inventory_items" (
    "id" TEXT NOT NULL,
    "sku" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "unit" TEXT,
    "unitPrice" DECIMAL(12,2),
    "reorderLevel" DECIMAL(12,2),
    "productCategoryId" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "deletedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "inventory_items_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "inventory_items_sku_key" ON "inventory_items"("sku");
CREATE INDEX "inventory_items_isActive_name_idx" ON "inventory_items"("isActive", "name");
CREATE INDEX "inventory_items_deletedAt_idx" ON "inventory_items"("deletedAt");
CREATE INDEX "inventory_items_productCategoryId_idx" ON "inventory_items"("productCategoryId");
ALTER TABLE "inventory_items" ADD CONSTRAINT "inventory_items_productCategoryId_fkey" FOREIGN KEY ("productCategoryId") REFERENCES "product_categories"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE TABLE "inventory_branch_stocks" (
    "id" TEXT NOT NULL,
    "inventoryItemId" TEXT NOT NULL,
    "branchId" TEXT NOT NULL,
    "quantity" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "inventory_branch_stocks_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "inventory_branch_stocks_inventoryItemId_branchId_key" ON "inventory_branch_stocks"("inventoryItemId", "branchId");
CREATE INDEX "inventory_branch_stocks_branchId_idx" ON "inventory_branch_stocks"("branchId");
ALTER TABLE "inventory_branch_stocks" ADD CONSTRAINT "inventory_branch_stocks_inventoryItemId_fkey" FOREIGN KEY ("inventoryItemId") REFERENCES "inventory_items"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "inventory_branch_stocks" ADD CONSTRAINT "inventory_branch_stocks_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "branches"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "inventory_movements" (
    "id" TEXT NOT NULL,
    "inventoryItemId" TEXT NOT NULL,
    "branchId" TEXT NOT NULL,
    "type" "InventoryMovementType" NOT NULL,
    "quantity" DECIMAL(12,2) NOT NULL,
    "balanceAfter" DECIMAL(12,2) NOT NULL,
    "reason" TEXT,
    "referenceType" TEXT,
    "referenceId" TEXT,
    "createdByUserId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "inventory_movements_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "inventory_movements_branchId_createdAt_idx" ON "inventory_movements"("branchId", "createdAt");
CREATE INDEX "inventory_movements_inventoryItemId_branchId_createdAt_idx" ON "inventory_movements"("inventoryItemId", "branchId", "createdAt");
ALTER TABLE "inventory_movements" ADD CONSTRAINT "inventory_movements_inventoryItemId_fkey" FOREIGN KEY ("inventoryItemId") REFERENCES "inventory_items"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "inventory_movements" ADD CONSTRAINT "inventory_movements_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "branches"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TABLE "inventory_item_serials" (
    "id" TEXT NOT NULL,
    "inventoryItemId" TEXT NOT NULL,
    "branchId" TEXT,
    "serialNumber" TEXT NOT NULL,
    "status" "InventorySerialStatus" NOT NULL DEFAULT 'IN_STOCK',
    "customerId" TEXT,
    "soldAt" DATE,
    "deletedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "inventory_item_serials_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "inventory_item_serials_serialNumber_key" ON "inventory_item_serials"("serialNumber");
CREATE INDEX "inventory_item_serials_inventoryItemId_idx" ON "inventory_item_serials"("inventoryItemId");
CREATE INDEX "inventory_item_serials_status_idx" ON "inventory_item_serials"("status");
CREATE INDEX "inventory_item_serials_customerId_idx" ON "inventory_item_serials"("customerId");
CREATE INDEX "inventory_item_serials_branchId_status_idx" ON "inventory_item_serials"("branchId", "status");
CREATE INDEX "inventory_item_serials_deletedAt_idx" ON "inventory_item_serials"("deletedAt");
ALTER TABLE "inventory_item_serials" ADD CONSTRAINT "inventory_item_serials_inventoryItemId_fkey" FOREIGN KEY ("inventoryItemId") REFERENCES "inventory_items"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "inventory_item_serials" ADD CONSTRAINT "inventory_item_serials_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "branches"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "inventory_item_serials" ADD CONSTRAINT "inventory_item_serials_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "customers"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE UNIQUE INDEX "warranties_inventorySerialId_key" ON "warranties"("inventorySerialId");
ALTER TABLE "warranties" ADD CONSTRAINT "warranties_inventorySerialId_fkey" FOREIGN KEY ("inventorySerialId") REFERENCES "inventory_item_serials"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Vendors + Purchase Orders
CREATE TABLE "vendors" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "code" TEXT,
    "contactName" TEXT,
    "phone" TEXT,
    "email" TEXT,
    "gstNumber" TEXT,
    "address" TEXT,
    "city" TEXT,
    "state" TEXT,
    "pincode" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "deletedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "vendors_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "vendors_code_key" ON "vendors"("code");
CREATE INDEX "vendors_isActive_name_idx" ON "vendors"("isActive", "name");
CREATE INDEX "vendors_deletedAt_idx" ON "vendors"("deletedAt");

CREATE TABLE "purchase_orders" (
    "id" TEXT NOT NULL,
    "poNo" TEXT NOT NULL,
    "branchId" TEXT NOT NULL,
    "vendorId" TEXT NOT NULL,
    "sourceQuotationId" TEXT,
    "status" "PurchaseOrderStatus" NOT NULL DEFAULT 'DRAFT',
    "issueDate" DATE NOT NULL,
    "validUntil" DATE NOT NULL,
    "subtotal" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "discountTotal" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "cgstAmount" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "sgstAmount" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "igstAmount" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "taxTotal" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "grandTotal" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "placeOfSupply" TEXT,
    "isInterState" BOOLEAN NOT NULL DEFAULT false,
    "billingCompanyName" TEXT,
    "billingContactName" TEXT,
    "billingPhone" TEXT,
    "billingAddress" TEXT,
    "billingCity" TEXT,
    "billingState" TEXT,
    "billingPincode" TEXT,
    "billingGstNumber" TEXT,
    "shippingSameAsBilling" BOOLEAN NOT NULL DEFAULT true,
    "shippingCompanyName" TEXT,
    "shippingContactName" TEXT,
    "shippingPhone" TEXT,
    "shippingAddress" TEXT,
    "shippingCity" TEXT,
    "shippingState" TEXT,
    "shippingPincode" TEXT,
    "shippingGstNumber" TEXT,
    "terms" TEXT,
    "notes" TEXT,
    "isDeleted" BOOLEAN NOT NULL DEFAULT false,
    "deletedAt" TIMESTAMP(3),
    "createdByUserId" TEXT,
    "approvedByUserId" TEXT,
    "approvedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "purchase_orders_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "purchase_orders_poNo_key" ON "purchase_orders"("poNo");
CREATE INDEX "purchase_orders_vendorId_idx" ON "purchase_orders"("vendorId");
CREATE INDEX "purchase_orders_sourceQuotationId_idx" ON "purchase_orders"("sourceQuotationId");
CREATE INDEX "purchase_orders_isDeleted_idx" ON "purchase_orders"("isDeleted");
CREATE INDEX "purchase_orders_branchId_status_issueDate_idx" ON "purchase_orders"("branchId", "status", "issueDate");
CREATE INDEX "purchase_orders_branchId_createdAt_idx" ON "purchase_orders"("branchId", "createdAt" DESC);
ALTER TABLE "purchase_orders" ADD CONSTRAINT "purchase_orders_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "branches"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "purchase_orders" ADD CONSTRAINT "purchase_orders_vendorId_fkey" FOREIGN KEY ("vendorId") REFERENCES "vendors"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "purchase_orders" ADD CONSTRAINT "purchase_orders_sourceQuotationId_fkey" FOREIGN KEY ("sourceQuotationId") REFERENCES "quotations"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "purchase_orders" ADD CONSTRAINT "purchase_orders_createdByUserId_fkey" FOREIGN KEY ("createdByUserId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "purchase_orders" ADD CONSTRAINT "purchase_orders_approvedByUserId_fkey" FOREIGN KEY ("approvedByUserId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE TABLE "purchase_order_line_items" (
    "id" TEXT NOT NULL,
    "purchaseOrderId" TEXT NOT NULL,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "lineType" "PurchaseOrderLineType" NOT NULL DEFAULT 'PRODUCT',
    "description" TEXT NOT NULL,
    "sku" TEXT,
    "uom" TEXT,
    "hsnSac" TEXT,
    "quantity" DECIMAL(10,2) NOT NULL,
    "unitPrice" DECIMAL(10,2) NOT NULL,
    "discountPercent" DECIMAL(5,2) NOT NULL DEFAULT 0,
    "taxableAmount" DECIMAL(12,2) NOT NULL,
    "gstRate" DECIMAL(5,2) NOT NULL,
    "cgst" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "sgst" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "igst" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "lineTotal" DECIMAL(12,2) NOT NULL,
    "warrantyMonths" INTEGER,
    "warrantyNotes" TEXT,
    CONSTRAINT "purchase_order_line_items_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "purchase_order_line_items_purchaseOrderId_sortOrder_idx" ON "purchase_order_line_items"("purchaseOrderId", "sortOrder");
ALTER TABLE "purchase_order_line_items" ADD CONSTRAINT "purchase_order_line_items_purchaseOrderId_fkey" FOREIGN KEY ("purchaseOrderId") REFERENCES "purchase_orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;
