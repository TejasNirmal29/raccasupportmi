-- Enterprise quotation module: permissions, settings branding, workflow, sales orders

-- Audit enum values
ALTER TYPE "AuditAction" ADD VALUE IF NOT EXISTS 'QUOTATION_APPROVED';
ALTER TYPE "AuditAction" ADD VALUE IF NOT EXISTS 'QUOTATION_SENT';
ALTER TYPE "AuditAction" ADD VALUE IF NOT EXISTS 'QUOTATION_DUPLICATED';
ALTER TYPE "AuditAction" ADD VALUE IF NOT EXISTS 'QUOTATION_CONVERTED';

-- Quotation status: CONVERTED
ALTER TYPE "QuotationStatus" ADD VALUE IF NOT EXISTS 'CONVERTED';

DO $$ BEGIN
  CREATE TYPE "QuotationApprovalStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');
EXCEPTION WHEN duplicate_object THEN null;
END $$;

-- User quotation permissions
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "quotationCanCreate" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "quotationCanEdit" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "quotationCanApprove" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "quotationCanExport" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "quotationCanDelete" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "quotationViewOnly" BOOLEAN NOT NULL DEFAULT false;

-- Quotation extended fields
ALTER TABLE "quotations" ADD COLUMN IF NOT EXISTS "referenceNo" TEXT;
ALTER TABLE "quotations" ADD COLUMN IF NOT EXISTS "currency" TEXT DEFAULT 'INR';
ALTER TABLE "quotations" ADD COLUMN IF NOT EXISTS "salespersonUserId" TEXT;
ALTER TABLE "quotations" ADD COLUMN IF NOT EXISTS "approvedAt" TIMESTAMP(3);
ALTER TABLE "quotations" ADD COLUMN IF NOT EXISTS "approvedByUserId" TEXT;
ALTER TABLE "quotations" ADD COLUMN IF NOT EXISTS "sentAt" TIMESTAMP(3);
ALTER TABLE "quotations" ADD COLUMN IF NOT EXISTS "emailSentTo" TEXT;

-- Quotation settings branding + templates
ALTER TABLE "quotation_settings" ADD COLUMN IF NOT EXISTS "website" TEXT;
ALTER TABLE "quotation_settings" ADD COLUMN IF NOT EXISTS "defaultCurrency" TEXT DEFAULT 'INR';
ALTER TABLE "quotation_settings" ADD COLUMN IF NOT EXISTS "bankBranch" TEXT;
ALTER TABLE "quotation_settings" ADD COLUMN IF NOT EXISTS "bankAccountName" TEXT;
ALTER TABLE "quotation_settings" ADD COLUMN IF NOT EXISTS "swift" TEXT;
ALTER TABLE "quotation_settings" ADD COLUMN IF NOT EXISTS "upiQrPath" TEXT;
ALTER TABLE "quotation_settings" ADD COLUMN IF NOT EXISTS "logoPath" TEXT;
ALTER TABLE "quotation_settings" ADD COLUMN IF NOT EXISTS "headerBannerPath" TEXT;
ALTER TABLE "quotation_settings" ADD COLUMN IF NOT EXISTS "letterheadPath" TEXT;
ALTER TABLE "quotation_settings" ADD COLUMN IF NOT EXISTS "signatureImagePath" TEXT;
ALTER TABLE "quotation_settings" ADD COLUMN IF NOT EXISTS "stampImagePath" TEXT;
ALTER TABLE "quotation_settings" ADD COLUMN IF NOT EXISTS "pdfTemplate" JSONB;
ALTER TABLE "quotation_settings" ADD COLUMN IF NOT EXISTS "excelTemplate" JSONB;
ALTER TABLE "quotation_settings" ADD COLUMN IF NOT EXISTS "defaultGstRate" DECIMAL(5,2);
ALTER TABLE "quotation_settings" ADD COLUMN IF NOT EXISTS "gstEnabled" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "quotation_settings" ADD COLUMN IF NOT EXISTS "reverseCharge" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "quotation_settings" ADD COLUMN IF NOT EXISTS "salespersonDefaultId" TEXT;
ALTER TABLE "quotation_settings" ADD COLUMN IF NOT EXISTS "notificationSettings" JSONB;

CREATE TABLE IF NOT EXISTS "quotation_status_history" (
    "id" TEXT NOT NULL,
    "quotationId" TEXT NOT NULL,
    "fromStatus" "QuotationStatus",
    "toStatus" "QuotationStatus" NOT NULL,
    "changedByUserId" TEXT,
    "changedByName" TEXT,
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "quotation_status_history_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "quotation_comments" (
    "id" TEXT NOT NULL,
    "quotationId" TEXT NOT NULL,
    "userId" TEXT,
    "authorName" TEXT,
    "body" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "quotation_comments_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "quotation_attachments" (
    "id" TEXT NOT NULL,
    "quotationId" TEXT NOT NULL,
    "fileName" TEXT NOT NULL,
    "filePath" TEXT NOT NULL,
    "mimeType" TEXT,
    "fileSize" INTEGER,
    "uploadedByUserId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "quotation_attachments_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "quotation_approvals" (
    "id" TEXT NOT NULL,
    "quotationId" TEXT NOT NULL,
    "status" "QuotationApprovalStatus" NOT NULL DEFAULT 'PENDING',
    "requestedByUserId" TEXT,
    "approvedByUserId" TEXT,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "resolvedAt" TIMESTAMP(3),
    CONSTRAINT "quotation_approvals_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "sales_orders" (
    "id" TEXT NOT NULL,
    "orderNo" TEXT NOT NULL,
    "quotationId" TEXT,
    "customerId" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'OPEN',
    "orderDate" DATE NOT NULL,
    "grandTotal" DECIMAL(12,2) NOT NULL,
    "currency" TEXT DEFAULT 'INR',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "sales_orders_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "sales_order_line_items" (
    "id" TEXT NOT NULL,
    "salesOrderId" TEXT NOT NULL,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "description" TEXT NOT NULL,
    "quantity" DECIMAL(12,3) NOT NULL,
    "unitPrice" DECIMAL(12,2) NOT NULL,
    "lineTotal" DECIMAL(12,2) NOT NULL,
    CONSTRAINT "sales_order_line_items_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "sales_orders_orderNo_key" ON "sales_orders"("orderNo");
CREATE UNIQUE INDEX IF NOT EXISTS "sales_orders_quotationId_key" ON "sales_orders"("quotationId");
CREATE INDEX IF NOT EXISTS "sales_orders_customerId_idx" ON "sales_orders"("customerId");
CREATE INDEX IF NOT EXISTS "quotation_status_history_quotationId_createdAt_idx" ON "quotation_status_history"("quotationId", "createdAt");
CREATE INDEX IF NOT EXISTS "quotation_comments_quotationId_createdAt_idx" ON "quotation_comments"("quotationId", "createdAt");
CREATE INDEX IF NOT EXISTS "quotation_attachments_quotationId_idx" ON "quotation_attachments"("quotationId");
CREATE INDEX IF NOT EXISTS "quotation_approvals_quotationId_status_idx" ON "quotation_approvals"("quotationId", "status");
CREATE INDEX IF NOT EXISTS "sales_order_line_items_salesOrderId_sortOrder_idx" ON "sales_order_line_items"("salesOrderId", "sortOrder");

DO $$ BEGIN
  ALTER TABLE "quotations" ADD CONSTRAINT "quotations_salespersonUserId_fkey"
    FOREIGN KEY ("salespersonUserId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "quotations" ADD CONSTRAINT "quotations_approvedByUserId_fkey"
    FOREIGN KEY ("approvedByUserId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "quotation_status_history" ADD CONSTRAINT "quotation_status_history_quotationId_fkey"
    FOREIGN KEY ("quotationId") REFERENCES "quotations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "quotation_comments" ADD CONSTRAINT "quotation_comments_quotationId_fkey"
    FOREIGN KEY ("quotationId") REFERENCES "quotations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "quotation_comments" ADD CONSTRAINT "quotation_comments_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "quotation_attachments" ADD CONSTRAINT "quotation_attachments_quotationId_fkey"
    FOREIGN KEY ("quotationId") REFERENCES "quotations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "quotation_approvals" ADD CONSTRAINT "quotation_approvals_quotationId_fkey"
    FOREIGN KEY ("quotationId") REFERENCES "quotations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "quotation_approvals" ADD CONSTRAINT "quotation_approvals_requestedByUserId_fkey"
    FOREIGN KEY ("requestedByUserId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "quotation_approvals" ADD CONSTRAINT "quotation_approvals_approvedByUserId_fkey"
    FOREIGN KEY ("approvedByUserId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "sales_orders" ADD CONSTRAINT "sales_orders_quotationId_fkey"
    FOREIGN KEY ("quotationId") REFERENCES "quotations"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "sales_orders" ADD CONSTRAINT "sales_orders_customerId_fkey"
    FOREIGN KEY ("customerId") REFERENCES "customers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "sales_order_line_items" ADD CONSTRAINT "sales_order_line_items_salesOrderId_fkey"
    FOREIGN KEY ("salesOrderId") REFERENCES "sales_orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null;
END $$;
