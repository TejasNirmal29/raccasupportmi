/*
  Warnings:

  - You are about to drop the column `pocEmail` on the `tickets` table. All the data in the column will be lost.
  - You are about to drop the column `pocName` on the `tickets` table. All the data in the column will be lost.
  - You are about to drop the column `pocPhone` on the `tickets` table. All the data in the column will be lost.
  - You are about to drop the `secondary_contacts` table. If the table is not empty, all the data it contains will be lost.

*/
-- DropForeignKey
ALTER TABLE "secondary_contacts" DROP CONSTRAINT "secondary_contacts_customerId_fkey";

-- AlterTable
ALTER TABLE "tickets" DROP COLUMN "pocEmail",
DROP COLUMN "pocName",
DROP COLUMN "pocPhone",
ADD COLUMN     "secondaryPhone" TEXT;

-- DropTable
DROP TABLE "secondary_contacts";
