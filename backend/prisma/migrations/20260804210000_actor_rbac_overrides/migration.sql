-- Actor RBAC: audience on roles, tech orgRole, per-person overrides

CREATE TYPE "OrgRoleAudience" AS ENUM ('ADMIN', 'TECHNICIAN', 'BOTH');

ALTER TABLE "org_roles" ADD COLUMN IF NOT EXISTS "description" TEXT;
ALTER TABLE "org_roles" ADD COLUMN IF NOT EXISTS "audience" "OrgRoleAudience" NOT NULL DEFAULT 'ADMIN';
CREATE INDEX IF NOT EXISTS "org_roles_audience_isActive_idx" ON "org_roles"("audience", "isActive");

ALTER TABLE "technicians" ADD COLUMN IF NOT EXISTS "orgRoleId" TEXT;
CREATE INDEX IF NOT EXISTS "technicians_orgRoleId_idx" ON "technicians"("orgRoleId");
ALTER TABLE "technicians" ADD CONSTRAINT "technicians_orgRoleId_fkey"
  FOREIGN KEY ("orgRoleId") REFERENCES "org_roles"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE TABLE IF NOT EXISTS "actor_permission_overrides" (
  "id" TEXT NOT NULL,
  "module" "AppModule" NOT NULL,
  "userId" TEXT,
  "technicianId" TEXT,
  "denyModule" BOOLEAN NOT NULL DEFAULT false,
  "canView" BOOLEAN,
  "canCreate" BOOLEAN,
  "canEdit" BOOLEAN,
  "canApprove" BOOLEAN,
  "canDelete" BOOLEAN,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "actor_permission_overrides_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "actor_permission_overrides_userId_module_key"
  ON "actor_permission_overrides"("userId", "module");
CREATE UNIQUE INDEX IF NOT EXISTS "actor_permission_overrides_technicianId_module_key"
  ON "actor_permission_overrides"("technicianId", "module");
CREATE INDEX IF NOT EXISTS "actor_permission_overrides_userId_idx"
  ON "actor_permission_overrides"("userId");
CREATE INDEX IF NOT EXISTS "actor_permission_overrides_technicianId_idx"
  ON "actor_permission_overrides"("technicianId");

ALTER TABLE "actor_permission_overrides" ADD CONSTRAINT "actor_permission_overrides_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "actor_permission_overrides" ADD CONSTRAINT "actor_permission_overrides_technicianId_fkey"
  FOREIGN KEY ("technicianId") REFERENCES "technicians"("id") ON DELETE CASCADE ON UPDATE CASCADE;
