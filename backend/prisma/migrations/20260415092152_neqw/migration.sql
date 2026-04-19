/*
  Warnings:

  - The values [REMINDER_CREATED,REMINDER_DELETED] on the enum `AuditAction` will be removed. If these variants are still used in the database, this will fail.
  - The values [REMINDER] on the enum `NotificationType` will be removed. If these variants are still used in the database, this will fail.
  - You are about to drop the `reminders` table. If the table is not empty, all the data it contains will be lost.

*/
-- AlterEnum
BEGIN;
CREATE TYPE "AuditAction_new" AS ENUM ('TICKET_CREATED', 'TICKET_UPDATED', 'TICKET_CLOSED', 'TICKET_DELETED', 'TICKET_STATUS_CHANGED', 'TECHNICIAN_ASSIGNED', 'TECHNICIAN_CREATED', 'TECHNICIAN_UPDATED', 'TECHNICIAN_DELETED', 'CUSTOMER_CREATED', 'CUSTOMER_UPDATED', 'CUSTOMER_DELETED', 'ADMIN_CREATED', 'ADMIN_UPDATED', 'ADMIN_DELETED', 'PRODUCT_CATEGORY_CREATED', 'PRODUCT_CATEGORY_UPDATED', 'PRODUCT_CATEGORY_DELETED', 'ESCALATION_SENT', 'NOTIFICATION_SENT', 'LOGIN', 'CLOCK_IN', 'CLOCK_OUT');
ALTER TABLE "audit_logs" ALTER COLUMN "action" TYPE "AuditAction_new" USING ("action"::text::"AuditAction_new");
ALTER TYPE "AuditAction" RENAME TO "AuditAction_old";
ALTER TYPE "AuditAction_new" RENAME TO "AuditAction";
DROP TYPE "public"."AuditAction_old";
COMMIT;

-- AlterEnum
BEGIN;
CREATE TYPE "NotificationType_new" AS ENUM ('TICKET_CREATED', 'TICKET_CLOSED', 'TICKET_ESCALATION', 'TECHNICIAN_ASSIGNED');
ALTER TABLE "notifications" ALTER COLUMN "type" TYPE "NotificationType_new" USING ("type"::text::"NotificationType_new");
ALTER TABLE "tech_notifications" ALTER COLUMN "type" TYPE "NotificationType_new" USING ("type"::text::"NotificationType_new");
ALTER TYPE "NotificationType" RENAME TO "NotificationType_old";
ALTER TYPE "NotificationType_new" RENAME TO "NotificationType";
DROP TYPE "public"."NotificationType_old";
COMMIT;

-- DropForeignKey
ALTER TABLE "reminders" DROP CONSTRAINT "reminders_createdById_fkey";

-- DropForeignKey
ALTER TABLE "reminders" DROP CONSTRAINT "reminders_ticketId_fkey";

-- DropTable
DROP TABLE "reminders";
