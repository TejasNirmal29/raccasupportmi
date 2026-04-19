/*
  Warnings:

  - The values [SERVICE_CREATED,SERVICE_UPDATED,SERVICE_DELETED] on the enum `AuditAction` will be removed. If these variants are still used in the database, this will fail.
  - You are about to drop the column `otherService` on the `tickets` table. All the data in the column will be lost.
  - You are about to drop the column `serviceCatalogId` on the `tickets` table. All the data in the column will be lost.
  - You are about to drop the `service_catalog` table. If the table is not empty, all the data it contains will be lost.
  - Added the required column `pocEmail` to the `tickets` table without a default value. This is not possible if the table is not empty.
  - Added the required column `pocName` to the `tickets` table without a default value. This is not possible if the table is not empty.
  - Added the required column `pocPhone` to the `tickets` table without a default value. This is not possible if the table is not empty.
  - Added the required column `productCategoryId` to the `tickets` table without a default value. This is not possible if the table is not empty.

*/
-- AlterEnum
BEGIN;
CREATE TYPE "AuditAction_new" AS ENUM ('TICKET_CREATED', 'TICKET_UPDATED', 'TICKET_CLOSED', 'TICKET_DELETED', 'TICKET_STATUS_CHANGED', 'TECHNICIAN_ASSIGNED', 'TECHNICIAN_CREATED', 'TECHNICIAN_UPDATED', 'TECHNICIAN_DELETED', 'CUSTOMER_CREATED', 'CUSTOMER_UPDATED', 'CUSTOMER_DELETED', 'ADMIN_CREATED', 'ADMIN_UPDATED', 'ADMIN_DELETED', 'PRODUCT_CATEGORY_CREATED', 'PRODUCT_CATEGORY_UPDATED', 'PRODUCT_CATEGORY_DELETED', 'REMINDER_CREATED', 'REMINDER_DELETED', 'ESCALATION_SENT', 'NOTIFICATION_SENT', 'LOGIN', 'CLOCK_IN', 'CLOCK_OUT');
ALTER TABLE "audit_logs" ALTER COLUMN "action" TYPE "AuditAction_new" USING ("action"::text::"AuditAction_new");
ALTER TYPE "AuditAction" RENAME TO "AuditAction_old";
ALTER TYPE "AuditAction_new" RENAME TO "AuditAction";
DROP TYPE "public"."AuditAction_old";
COMMIT;

-- DropForeignKey
ALTER TABLE "tickets" DROP CONSTRAINT "tickets_serviceCatalogId_fkey";

-- DropIndex
DROP INDEX "tickets_serviceCatalogId_idx";

-- AlterTable
ALTER TABLE "tickets" DROP COLUMN "otherService",
DROP COLUMN "serviceCatalogId",
ADD COLUMN     "otherProduct" TEXT,
ADD COLUMN     "pocEmail" TEXT NOT NULL,
ADD COLUMN     "pocName" TEXT NOT NULL,
ADD COLUMN     "pocPhone" TEXT NOT NULL,
ADD COLUMN     "productCategoryId" TEXT NOT NULL;

-- DropTable
DROP TABLE "service_catalog";

-- CreateTable
CREATE TABLE "product_categories" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "isDefault" BOOLEAN NOT NULL DEFAULT false,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "product_categories_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "product_categories_name_key" ON "product_categories"("name");

-- CreateIndex
CREATE INDEX "tickets_productCategoryId_idx" ON "tickets"("productCategoryId");

-- AddForeignKey
ALTER TABLE "tickets" ADD CONSTRAINT "tickets_productCategoryId_fkey" FOREIGN KEY ("productCategoryId") REFERENCES "product_categories"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
