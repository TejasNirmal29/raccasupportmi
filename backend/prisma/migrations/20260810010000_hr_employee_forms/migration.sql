-- CreateEnum
CREATE TYPE "HrFormKind" AS ENUM ('ONBOARDING', 'RETIREMENT');

-- CreateEnum
CREATE TYPE "HrFormSubmissionStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');

-- AlterTable
ALTER TABLE "technicians" ADD COLUMN IF NOT EXISTS "exitDate" DATE;

-- CreateTable
CREATE TABLE "hr_form_links" (
    "id" TEXT NOT NULL,
    "kind" "HrFormKind" NOT NULL,
    "token" TEXT NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "hr_form_links_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "hr_form_submissions" (
    "id" TEXT NOT NULL,
    "kind" "HrFormKind" NOT NULL,
    "status" "HrFormSubmissionStatus" NOT NULL DEFAULT 'PENDING',
    "fullName" TEXT,
    "email" TEXT,
    "phone" TEXT,
    "city" TEXT,
    "address" TEXT,
    "panNumber" TEXT,
    "dob" DATE,
    "joinDate" DATE,
    "techId" TEXT,
    "technicianId" TEXT,
    "lastWorkingDate" DATE,
    "reason" TEXT,
    "remarks" TEXT,
    "reviewedById" TEXT,
    "reviewedAt" TIMESTAMP(3),
    "reviewNote" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "hr_form_submissions_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "hr_form_links_kind_key" ON "hr_form_links"("kind");

-- CreateIndex
CREATE UNIQUE INDEX "hr_form_links_token_key" ON "hr_form_links"("token");

-- CreateIndex
CREATE INDEX "hr_form_submissions_kind_status_idx" ON "hr_form_submissions"("kind", "status");

-- CreateIndex
CREATE INDEX "hr_form_submissions_createdAt_idx" ON "hr_form_submissions"("createdAt");

-- CreateIndex
CREATE INDEX "hr_form_submissions_technicianId_idx" ON "hr_form_submissions"("technicianId");

-- AddForeignKey
ALTER TABLE "hr_form_submissions" ADD CONSTRAINT "hr_form_submissions_technicianId_fkey" FOREIGN KEY ("technicianId") REFERENCES "technicians"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hr_form_submissions" ADD CONSTRAINT "hr_form_submissions_reviewedById_fkey" FOREIGN KEY ("reviewedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
