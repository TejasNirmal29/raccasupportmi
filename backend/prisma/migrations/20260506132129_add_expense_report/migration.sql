-- CreateEnum
CREATE TYPE "ExpenseCategory" AS ENUM ('LOGISTICS', 'STATIONARY', 'TRAVEL', 'FOOD', 'STAY', 'OTHER');

-- CreateEnum
CREATE TYPE "ExpenseStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "AuditAction" ADD VALUE 'EXPENSE_CREATED';
ALTER TYPE "AuditAction" ADD VALUE 'EXPENSE_UPDATED';
ALTER TYPE "AuditAction" ADD VALUE 'EXPENSE_APPROVED';
ALTER TYPE "AuditAction" ADD VALUE 'EXPENSE_REJECTED';

-- CreateTable
CREATE TABLE "expense_reports" (
    "id" TEXT NOT NULL,
    "category" "ExpenseCategory" NOT NULL,
    "otherCategory" TEXT,
    "spentAt" DATE NOT NULL,
    "amount" DECIMAL(10,2) NOT NULL,
    "description" TEXT,
    "customerName" TEXT,
    "poNumber" TEXT,
    "receiptUrl" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "status" "ExpenseStatus" NOT NULL DEFAULT 'PENDING',
    "rejectionReason" TEXT,
    "approvedById" TEXT,
    "approvedByName" TEXT,
    "approvedAt" TIMESTAMP(3),
    "submittedByUserId" TEXT,
    "submittedByTechId" TEXT,
    "submittedByActorName" TEXT NOT NULL,
    "submittedByActorType" "ActorType" NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "expense_reports_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "expense_reports_status_idx" ON "expense_reports"("status");

-- CreateIndex
CREATE INDEX "expense_reports_category_idx" ON "expense_reports"("category");

-- CreateIndex
CREATE INDEX "expense_reports_spentAt_idx" ON "expense_reports"("spentAt");

-- CreateIndex
CREATE INDEX "expense_reports_approvedById_idx" ON "expense_reports"("approvedById");

-- CreateIndex
CREATE INDEX "expense_reports_submittedByUserId_idx" ON "expense_reports"("submittedByUserId");

-- CreateIndex
CREATE INDEX "expense_reports_submittedByTechId_idx" ON "expense_reports"("submittedByTechId");

-- CreateIndex
CREATE INDEX "expense_reports_status_createdAt_idx" ON "expense_reports"("status", "createdAt" DESC);

-- CreateIndex
CREATE INDEX "expense_reports_submittedByTechId_status_idx" ON "expense_reports"("submittedByTechId", "status");

-- CreateIndex
CREATE INDEX "expense_reports_submittedByUserId_status_idx" ON "expense_reports"("submittedByUserId", "status");

-- CreateIndex
CREATE INDEX "audit_logs_ticketId_idx" ON "audit_logs"("ticketId");

-- CreateIndex
CREATE INDEX "customers_gstNumber_idx" ON "customers"("gstNumber");

-- CreateIndex
CREATE INDEX "ticket_status_history_ticketId_changedAt_idx" ON "ticket_status_history"("ticketId", "changedAt" ASC);

-- AddForeignKey
ALTER TABLE "expense_reports" ADD CONSTRAINT "expense_reports_approvedById_fkey" FOREIGN KEY ("approvedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "expense_reports" ADD CONSTRAINT "expense_reports_submittedByUserId_fkey" FOREIGN KEY ("submittedByUserId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "expense_reports" ADD CONSTRAINT "expense_reports_submittedByTechId_fkey" FOREIGN KEY ("submittedByTechId") REFERENCES "technicians"("id") ON DELETE SET NULL ON UPDATE CASCADE;
