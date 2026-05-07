/*
  Warnings:

  - Added the required column `approvalTakenFromType` to the `expense_reports` table without a default value. This is not possible if the table is not empty.

*/
-- CreateEnum
CREATE TYPE "ApprovalTakenFromType" AS ENUM ('ADMIN', 'OTHER');

-- AlterTable
ALTER TABLE "expense_reports" ADD COLUMN     "approvalTakenFromId" TEXT,
ADD COLUMN     "approvalTakenFromName" TEXT,
ADD COLUMN     "approvalTakenFromType" "ApprovalTakenFromType" NOT NULL;

-- CreateIndex
CREATE INDEX "expense_reports_approvalTakenFromId_idx" ON "expense_reports"("approvalTakenFromId");

-- AddForeignKey
ALTER TABLE "expense_reports" ADD CONSTRAINT "expense_reports_approvalTakenFromId_fkey" FOREIGN KEY ("approvalTakenFromId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
