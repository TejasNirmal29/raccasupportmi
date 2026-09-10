-- Grant Leads module on chart roles (admin + technician) that include it in the matrix.
-- Safe to re-run: upserts by (roleId, module).

INSERT INTO "org_role_permissions" (
  "id",
  "roleId",
  "module",
  "canView",
  "canCreate",
  "canEdit",
  "canApprove",
  "canDelete"
)
SELECT
  gen_random_uuid()::text,
  r."id",
  'LEADS'::"AppModule",
  true,
  true,
  true,
  CASE WHEN r."code" = 'SUPER_ADMIN' THEN true ELSE false END,
  false
FROM "org_roles" r
WHERE r."code" IN (
  -- Admin
  'SALES',
  'SITE_SUPERVISOR',
  'BRANCH_HEAD',
  'DEPT_HEAD',
  'SUPER_ADMIN',
  -- Technician (TECH_CORE / leadership / sales)
  'TECH_FIELD',
  'TECH_SERVICE',
  'TECH_SALES',
  'TECH_QUOTES',
  'TECH_PROCUREMENT',
  'TECH_LOGISTICS',
  'TECH_SITE_SUPERVISOR',
  'TECH_BRANCH_HEAD',
  'TECH_DEPT_HEAD',
  'TECH_LEAD'
)
ON CONFLICT ("roleId", "module") DO UPDATE SET
  "canView" = EXCLUDED."canView",
  "canCreate" = EXCLUDED."canCreate",
  "canEdit" = EXCLUDED."canEdit",
  "canApprove" = EXCLUDED."canApprove",
  "canDelete" = false;
