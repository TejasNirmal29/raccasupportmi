-- Technicians: optional company-wide branch visibility (parity with admin canViewAllBranches)
ALTER TABLE "technicians" ADD COLUMN IF NOT EXISTS "canViewAllBranches" BOOLEAN NOT NULL DEFAULT false;
