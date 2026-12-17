-- Additive data migration: grant Customer POs to the existing TECH_LOGISTICS
-- system technician role (view/create/edit) and SUPER_ADMIN system admin role
-- (view/create/edit/approve).
INSERT INTO org_role_permissions (
  id,
  "roleId",
  module,
  "canView",
  "canCreate",
  "canEdit",
  "canApprove",
  "canDelete"
)
SELECT
  gen_random_uuid()::text,
  r.id,
  'CUSTOMER_POS'::"AppModule",
  v."canView",
  v."canCreate",
  v."canEdit",
  v."canApprove",
  v."canDelete"
FROM (
  VALUES
    ('TECH_LOGISTICS', 'TECHNICIAN'::"OrgRoleAudience", true, true, true, false, false),
    ('SUPER_ADMIN', 'ADMIN'::"OrgRoleAudience", true, true, true, true, false)
) AS v(code, audience, "canView", "canCreate", "canEdit", "canApprove", "canDelete")
JOIN org_roles r
  ON r.code = v.code
 AND r."isSystem" = true
 AND r.audience = v.audience
ON CONFLICT ("roleId", module) DO UPDATE
SET
  "canView" = EXCLUDED."canView",
  "canCreate" = EXCLUDED."canCreate",
  "canEdit" = EXCLUDED."canEdit",
  "canApprove" = EXCLUDED."canApprove",
  "canDelete" = EXCLUDED."canDelete";
