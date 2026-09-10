-- CRM Leads module
CREATE TYPE "LeadPlatform" AS ENUM (
  'INSTAGRAM',
  'FACEBOOK',
  'LINKEDIN',
  'WHATSAPP',
  'GOOGLE_MAPS',
  'GOOGLE_ADS',
  'TWITTER',
  'THREADS',
  'MANUAL'
);

CREATE TYPE "LeadStatus" AS ENUM (
  'NEW',
  'CONTACTED',
  'QUALIFIED',
  'CONVERTED',
  'LOST'
);

ALTER TYPE "AppModule" ADD VALUE IF NOT EXISTS 'LEADS';

CREATE TABLE IF NOT EXISTS "lead_campaigns" (
  "id" TEXT NOT NULL,
  "slug" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "isActive" BOOLEAN NOT NULL DEFAULT true,
  "branchId" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "lead_campaigns_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "lead_campaigns_slug_key" ON "lead_campaigns"("slug");
CREATE INDEX IF NOT EXISTS "lead_campaigns_isActive_idx" ON "lead_campaigns"("isActive");
CREATE INDEX IF NOT EXISTS "lead_campaigns_branchId_idx" ON "lead_campaigns"("branchId");

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'lead_campaigns_branchId_fkey'
  ) THEN
    ALTER TABLE "lead_campaigns"
      ADD CONSTRAINT "lead_campaigns_branchId_fkey"
      FOREIGN KEY ("branchId") REFERENCES "branches"("id")
      ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS "leads" (
  "id" TEXT NOT NULL,
  "companyName" TEXT NOT NULL,
  "contactName" TEXT NOT NULL,
  "email" TEXT NOT NULL,
  "phone" TEXT NOT NULL,
  "city" TEXT NOT NULL,
  "address" TEXT,
  "notes" TEXT,
  "platform" "LeadPlatform" NOT NULL,
  "campaignId" TEXT,
  "utmSource" TEXT,
  "utmMedium" TEXT,
  "utmCampaign" TEXT,
  "utmContent" TEXT,
  "utmTerm" TEXT,
  "status" "LeadStatus" NOT NULL DEFAULT 'NEW',
  "branchId" TEXT,
  "assigneeUserId" TEXT,
  "assigneeTechId" TEXT,
  "createdByUserId" TEXT,
  "createdByTechId" TEXT,
  "convertedCustomerId" TEXT,
  "isDeleted" BOOLEAN NOT NULL DEFAULT false,
  "deletedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "leads_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "leads_status_createdAt_idx" ON "leads"("status", "createdAt");
CREATE INDEX IF NOT EXISTS "leads_campaignId_idx" ON "leads"("campaignId");
CREATE INDEX IF NOT EXISTS "leads_platform_idx" ON "leads"("platform");
CREATE INDEX IF NOT EXISTS "leads_assigneeUserId_idx" ON "leads"("assigneeUserId");
CREATE INDEX IF NOT EXISTS "leads_assigneeTechId_idx" ON "leads"("assigneeTechId");
CREATE INDEX IF NOT EXISTS "leads_branchId_idx" ON "leads"("branchId");
CREATE INDEX IF NOT EXISTS "leads_isDeleted_idx" ON "leads"("isDeleted");
CREATE INDEX IF NOT EXISTS "leads_createdByUserId_idx" ON "leads"("createdByUserId");
CREATE INDEX IF NOT EXISTS "leads_createdByTechId_idx" ON "leads"("createdByTechId");

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'leads_campaignId_fkey') THEN
    ALTER TABLE "leads" ADD CONSTRAINT "leads_campaignId_fkey"
      FOREIGN KEY ("campaignId") REFERENCES "lead_campaigns"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'leads_branchId_fkey') THEN
    ALTER TABLE "leads" ADD CONSTRAINT "leads_branchId_fkey"
      FOREIGN KEY ("branchId") REFERENCES "branches"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'leads_assigneeUserId_fkey') THEN
    ALTER TABLE "leads" ADD CONSTRAINT "leads_assigneeUserId_fkey"
      FOREIGN KEY ("assigneeUserId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'leads_assigneeTechId_fkey') THEN
    ALTER TABLE "leads" ADD CONSTRAINT "leads_assigneeTechId_fkey"
      FOREIGN KEY ("assigneeTechId") REFERENCES "technicians"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'leads_createdByUserId_fkey') THEN
    ALTER TABLE "leads" ADD CONSTRAINT "leads_createdByUserId_fkey"
      FOREIGN KEY ("createdByUserId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'leads_createdByTechId_fkey') THEN
    ALTER TABLE "leads" ADD CONSTRAINT "leads_createdByTechId_fkey"
      FOREIGN KEY ("createdByTechId") REFERENCES "technicians"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'leads_convertedCustomerId_fkey') THEN
    ALTER TABLE "leads" ADD CONSTRAINT "leads_convertedCustomerId_fkey"
      FOREIGN KEY ("convertedCustomerId") REFERENCES "customers"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;
