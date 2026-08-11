-- AlterTable
ALTER TABLE "hr_form_submissions" ADD COLUMN IF NOT EXISTS "formLinkToken" TEXT;
ALTER TABLE "hr_form_submissions" ADD COLUMN IF NOT EXISTS "publicAccessToken" TEXT;
ALTER TABLE "hr_form_submissions" ADD COLUMN IF NOT EXISTS "requestedReturnDocs" TEXT[] DEFAULT ARRAY[]::TEXT[];
ALTER TABLE "hr_form_submissions" ADD COLUMN IF NOT EXISTS "returnDocsNote" TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS "hr_form_submissions_publicAccessToken_key" ON "hr_form_submissions"("publicAccessToken");

-- CreateEnum
DO $$ BEGIN
  CREATE TYPE "HrFormAttachmentDirection" AS ENUM ('HR_RETURN');
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

-- CreateTable
CREATE TABLE IF NOT EXISTS "hr_form_attachments" (
    "id" TEXT NOT NULL,
    "submissionId" TEXT NOT NULL,
    "direction" "HrFormAttachmentDirection" NOT NULL DEFAULT 'HR_RETURN',
    "docType" TEXT NOT NULL,
    "fileName" TEXT NOT NULL,
    "filePath" TEXT NOT NULL,
    "mimeType" TEXT,
    "fileSize" INTEGER,
    "uploadedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "hr_form_attachments_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "hr_form_attachments_submissionId_idx" ON "hr_form_attachments"("submissionId");

DO $$ BEGIN
  ALTER TABLE "hr_form_attachments" ADD CONSTRAINT "hr_form_attachments_submissionId_fkey" FOREIGN KEY ("submissionId") REFERENCES "hr_form_submissions"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
  ALTER TABLE "hr_form_attachments" ADD CONSTRAINT "hr_form_attachments_uploadedById_fkey" FOREIGN KEY ("uploadedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;
