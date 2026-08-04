-- Org chart foundation + new modules (additive)

-- Enums
CREATE TYPE "AppModule" AS ENUM (
  'TICKETS', 'WARRANTY', 'QUOTATIONS', 'PURCHASE_ENQUIRY', 'PURCHASE_ORDERS',
  'CUSTOMER_POS', 'INVENTORY', 'EXPENSES', 'ATTENDANCE', 'LEAVE', 'BRANCHES',
  'VENDORS', 'CUSTOMERS', 'TECHNICIANS', 'DEPARTMENTS', 'ROLES', 'PERFORMANCE',
  'AUDIT', 'SETTINGS', 'REMINDERS'
);

CREATE TYPE "PurchaseEnquiryStatus" AS ENUM ('DRAFT', 'SENT', 'QUOTED', 'CLOSED', 'CANCELLED');
CREATE TYPE "CustomerPoStatus" AS ENUM ('RECEIVED', 'LINKED', 'ARCHIVED');
CREATE TYPE "LeaveStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED', 'CANCELLED');
CREATE TYPE "LeaveType" AS ENUM ('CASUAL', 'SICK', 'EARNED', 'UNPAID', 'OTHER');

ALTER TYPE "InventoryMovementType" ADD VALUE IF NOT EXISTS 'PO_RECEIVE';
ALTER TYPE "AuditAction" ADD VALUE IF NOT EXISTS 'DEPARTMENT_CREATED';
ALTER TYPE "AuditAction" ADD VALUE IF NOT EXISTS 'DEPARTMENT_UPDATED';
ALTER TYPE "AuditAction" ADD VALUE IF NOT EXISTS 'DEPARTMENT_DELETED';
ALTER TYPE "AuditAction" ADD VALUE IF NOT EXISTS 'ORG_ROLE_CREATED';
ALTER TYPE "AuditAction" ADD VALUE IF NOT EXISTS 'ORG_ROLE_UPDATED';
ALTER TYPE "AuditAction" ADD VALUE IF NOT EXISTS 'ORG_ROLE_DELETED';
ALTER TYPE "AuditAction" ADD VALUE IF NOT EXISTS 'PURCHASE_ENQUIRY_CREATED';
ALTER TYPE "AuditAction" ADD VALUE IF NOT EXISTS 'PURCHASE_ENQUIRY_UPDATED';
ALTER TYPE "AuditAction" ADD VALUE IF NOT EXISTS 'PURCHASE_ENQUIRY_DELETED';
ALTER TYPE "AuditAction" ADD VALUE IF NOT EXISTS 'PURCHASE_ENQUIRY_SENT';
ALTER TYPE "AuditAction" ADD VALUE IF NOT EXISTS 'PURCHASE_ENQUIRY_CONVERTED';
ALTER TYPE "AuditAction" ADD VALUE IF NOT EXISTS 'CUSTOMER_PO_CREATED';
ALTER TYPE "AuditAction" ADD VALUE IF NOT EXISTS 'CUSTOMER_PO_UPDATED';
ALTER TYPE "AuditAction" ADD VALUE IF NOT EXISTS 'CUSTOMER_PO_DELETED';
ALTER TYPE "AuditAction" ADD VALUE IF NOT EXISTS 'LEAVE_REQUESTED';
ALTER TYPE "AuditAction" ADD VALUE IF NOT EXISTS 'LEAVE_APPROVED';
ALTER TYPE "AuditAction" ADD VALUE IF NOT EXISTS 'LEAVE_REJECTED';
ALTER TYPE "AuditAction" ADD VALUE IF NOT EXISTS 'LEAVE_CANCELLED';
ALTER TYPE "AuditAction" ADD VALUE IF NOT EXISTS 'PURCHASE_ORDER_RECEIVED';

-- Departments
CREATE TABLE "departments" (
  "id" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "code" TEXT NOT NULL,
  "isActive" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "departments_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "departments_code_key" ON "departments"("code");
CREATE INDEX "departments_isActive_idx" ON "departments"("isActive");

-- Org roles
CREATE TABLE "org_roles" (
  "id" TEXT NOT NULL,
  "code" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "isSystem" BOOLEAN NOT NULL DEFAULT false,
  "isActive" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "org_roles_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "org_roles_code_key" ON "org_roles"("code");
CREATE INDEX "org_roles_isActive_idx" ON "org_roles"("isActive");

CREATE TABLE "org_role_permissions" (
  "id" TEXT NOT NULL,
  "roleId" TEXT NOT NULL,
  "module" "AppModule" NOT NULL,
  "canView" BOOLEAN NOT NULL DEFAULT false,
  "canCreate" BOOLEAN NOT NULL DEFAULT false,
  "canEdit" BOOLEAN NOT NULL DEFAULT false,
  "canApprove" BOOLEAN NOT NULL DEFAULT false,
  "canDelete" BOOLEAN NOT NULL DEFAULT false,
  CONSTRAINT "org_role_permissions_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "org_role_permissions_roleId_module_key" ON "org_role_permissions"("roleId", "module");
CREATE INDEX "org_role_permissions_module_idx" ON "org_role_permissions"("module");
ALTER TABLE "org_role_permissions" ADD CONSTRAINT "org_role_permissions_roleId_fkey"
  FOREIGN KEY ("roleId") REFERENCES "org_roles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- User FKs
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "departmentId" TEXT;
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "orgRoleId" TEXT;
CREATE INDEX IF NOT EXISTS "users_departmentId_idx" ON "users"("departmentId");
CREATE INDEX IF NOT EXISTS "users_orgRoleId_idx" ON "users"("orgRoleId");
ALTER TABLE "users" ADD CONSTRAINT "users_departmentId_fkey"
  FOREIGN KEY ("departmentId") REFERENCES "departments"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "users" ADD CONSTRAINT "users_orgRoleId_fkey"
  FOREIGN KEY ("orgRoleId") REFERENCES "org_roles"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Purchase enquiries
CREATE TABLE "purchase_enquiries" (
  "id" TEXT NOT NULL,
  "enqNo" TEXT NOT NULL,
  "branchId" TEXT NOT NULL,
  "vendorId" TEXT,
  "status" "PurchaseEnquiryStatus" NOT NULL DEFAULT 'DRAFT',
  "subject" TEXT,
  "notes" TEXT,
  "issueDate" DATE NOT NULL,
  "validUntil" DATE,
  "convertedPurchaseOrderId" TEXT,
  "createdByUserId" TEXT,
  "isDeleted" BOOLEAN NOT NULL DEFAULT false,
  "deletedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "purchase_enquiries_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "purchase_enquiries_enqNo_key" ON "purchase_enquiries"("enqNo");
CREATE UNIQUE INDEX "purchase_enquiries_convertedPurchaseOrderId_key" ON "purchase_enquiries"("convertedPurchaseOrderId");
CREATE INDEX "purchase_enquiries_branchId_status_issueDate_idx" ON "purchase_enquiries"("branchId", "status", "issueDate");
CREATE INDEX "purchase_enquiries_vendorId_idx" ON "purchase_enquiries"("vendorId");
CREATE INDEX "purchase_enquiries_isDeleted_idx" ON "purchase_enquiries"("isDeleted");
ALTER TABLE "purchase_enquiries" ADD CONSTRAINT "purchase_enquiries_branchId_fkey"
  FOREIGN KEY ("branchId") REFERENCES "branches"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "purchase_enquiries" ADD CONSTRAINT "purchase_enquiries_vendorId_fkey"
  FOREIGN KEY ("vendorId") REFERENCES "vendors"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "purchase_enquiries" ADD CONSTRAINT "purchase_enquiries_convertedPurchaseOrderId_fkey"
  FOREIGN KEY ("convertedPurchaseOrderId") REFERENCES "purchase_orders"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "purchase_enquiries" ADD CONSTRAINT "purchase_enquiries_createdByUserId_fkey"
  FOREIGN KEY ("createdByUserId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE TABLE "purchase_enquiry_line_items" (
  "id" TEXT NOT NULL,
  "enquiryId" TEXT NOT NULL,
  "sortOrder" INTEGER NOT NULL DEFAULT 0,
  "description" TEXT NOT NULL,
  "sku" TEXT,
  "uom" TEXT,
  "quantity" DECIMAL(10,2) NOT NULL,
  "notes" TEXT,
  CONSTRAINT "purchase_enquiry_line_items_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "purchase_enquiry_line_items_enquiryId_sortOrder_idx" ON "purchase_enquiry_line_items"("enquiryId", "sortOrder");
ALTER TABLE "purchase_enquiry_line_items" ADD CONSTRAINT "purchase_enquiry_line_items_enquiryId_fkey"
  FOREIGN KEY ("enquiryId") REFERENCES "purchase_enquiries"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Customer POs
CREATE TABLE "customer_purchase_orders" (
  "id" TEXT NOT NULL,
  "poNumber" TEXT NOT NULL,
  "customerId" TEXT NOT NULL,
  "branchId" TEXT NOT NULL,
  "quotationId" TEXT,
  "receivedDate" DATE NOT NULL,
  "status" "CustomerPoStatus" NOT NULL DEFAULT 'RECEIVED',
  "filePath" TEXT,
  "fileName" TEXT,
  "notes" TEXT,
  "createdByUserId" TEXT,
  "isDeleted" BOOLEAN NOT NULL DEFAULT false,
  "deletedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "customer_purchase_orders_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "customer_purchase_orders_branchId_receivedDate_idx" ON "customer_purchase_orders"("branchId", "receivedDate");
CREATE INDEX "customer_purchase_orders_customerId_idx" ON "customer_purchase_orders"("customerId");
CREATE INDEX "customer_purchase_orders_quotationId_idx" ON "customer_purchase_orders"("quotationId");
CREATE INDEX "customer_purchase_orders_isDeleted_idx" ON "customer_purchase_orders"("isDeleted");
ALTER TABLE "customer_purchase_orders" ADD CONSTRAINT "customer_purchase_orders_customerId_fkey"
  FOREIGN KEY ("customerId") REFERENCES "customers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "customer_purchase_orders" ADD CONSTRAINT "customer_purchase_orders_branchId_fkey"
  FOREIGN KEY ("branchId") REFERENCES "branches"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "customer_purchase_orders" ADD CONSTRAINT "customer_purchase_orders_quotationId_fkey"
  FOREIGN KEY ("quotationId") REFERENCES "quotations"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "customer_purchase_orders" ADD CONSTRAINT "customer_purchase_orders_createdByUserId_fkey"
  FOREIGN KEY ("createdByUserId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Leave
CREATE TABLE "leave_requests" (
  "id" TEXT NOT NULL,
  "userId" TEXT,
  "technicianId" TEXT,
  "branchId" TEXT,
  "leaveType" "LeaveType" NOT NULL DEFAULT 'CASUAL',
  "status" "LeaveStatus" NOT NULL DEFAULT 'PENDING',
  "startDate" DATE NOT NULL,
  "endDate" DATE NOT NULL,
  "days" DECIMAL(5,1) NOT NULL,
  "reason" TEXT,
  "reviewNotes" TEXT,
  "approvedByUserId" TEXT,
  "reviewedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "leave_requests_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "leave_requests_status_startDate_idx" ON "leave_requests"("status", "startDate");
CREATE INDEX "leave_requests_userId_idx" ON "leave_requests"("userId");
CREATE INDEX "leave_requests_technicianId_idx" ON "leave_requests"("technicianId");
CREATE INDEX "leave_requests_branchId_idx" ON "leave_requests"("branchId");
ALTER TABLE "leave_requests" ADD CONSTRAINT "leave_requests_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "leave_requests" ADD CONSTRAINT "leave_requests_technicianId_fkey"
  FOREIGN KEY ("technicianId") REFERENCES "technicians"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "leave_requests" ADD CONSTRAINT "leave_requests_branchId_fkey"
  FOREIGN KEY ("branchId") REFERENCES "branches"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "leave_requests" ADD CONSTRAINT "leave_requests_approvedByUserId_fkey"
  FOREIGN KEY ("approvedByUserId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
