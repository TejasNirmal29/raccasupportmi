/*
  Warnings:

  - You are about to drop the column `changedBy` on the `ticket_status_history` table. All the data in the column will be lost.
  - You are about to drop the column `changedById` on the `ticket_status_history` table. All the data in the column will be lost.
  - You are about to drop the column `changedByRole` on the `ticket_status_history` table. All the data in the column will be lost.
  - You are about to drop the column `closedById` on the `tickets` table. All the data in the column will be lost.
  - You are about to drop the column `closedByUserId` on the `tickets` table. All the data in the column will be lost.
  - You are about to drop the column `createdById` on the `tickets` table. All the data in the column will be lost.
  - You are about to drop the column `createdByTechnicianId` on the `tickets` table. All the data in the column will be lost.
  - Added the required column `actorId` to the `ticket_status_history` table without a default value. This is not possible if the table is not empty.
  - Added the required column `actorName` to the `ticket_status_history` table without a default value. This is not possible if the table is not empty.
  - Added the required column `actorType` to the `ticket_status_history` table without a default value. This is not possible if the table is not empty.

*/
-- CreateEnum
CREATE TYPE "ActorType" AS ENUM ('USER', 'TECHNICIAN');

-- DropForeignKey
ALTER TABLE "tickets" DROP CONSTRAINT "tickets_closedById_fkey";

-- DropForeignKey
ALTER TABLE "tickets" DROP CONSTRAINT "tickets_closedByUserId_fkey";

-- DropForeignKey
ALTER TABLE "tickets" DROP CONSTRAINT "tickets_createdById_fkey";

-- DropForeignKey
ALTER TABLE "tickets" DROP CONSTRAINT "tickets_createdByTechnicianId_fkey";

-- AlterTable
ALTER TABLE "ticket_status_history" DROP COLUMN "changedBy",
DROP COLUMN "changedById",
DROP COLUMN "changedByRole",
ADD COLUMN     "actorId" TEXT NOT NULL,
ADD COLUMN     "actorName" TEXT NOT NULL,
ADD COLUMN     "actorType" "ActorType" NOT NULL;

-- AlterTable
ALTER TABLE "tickets" DROP COLUMN "closedById",
DROP COLUMN "closedByUserId",
DROP COLUMN "createdById",
DROP COLUMN "createdByTechnicianId",
ADD COLUMN     "closedByActorId" TEXT,
ADD COLUMN     "closedByActorType" "ActorType",
ADD COLUMN     "createdByTechId" TEXT,
ADD COLUMN     "createdByUserId" TEXT;

-- AddForeignKey
ALTER TABLE "tickets" ADD CONSTRAINT "tickets_createdByUserId_fkey" FOREIGN KEY ("createdByUserId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tickets" ADD CONSTRAINT "tickets_createdByTechId_fkey" FOREIGN KEY ("createdByTechId") REFERENCES "technicians"("id") ON DELETE SET NULL ON UPDATE CASCADE;
