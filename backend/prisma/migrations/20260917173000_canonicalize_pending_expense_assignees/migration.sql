-- A person can have both Admin and Technician logins with the same corporate
-- email. Pending reviews must target the Admin identity so actions are visible
-- when that person uses the admin portal.
UPDATE "expense_reports" AS expense
SET
  "assigneeUserId" = admin_user."id",
  "assigneeTechId" = NULL
FROM "technicians" AS technician
JOIN "users" AS admin_user
  ON LOWER(TRIM(admin_user."email")) = LOWER(TRIM(technician."email"))
WHERE expense."assigneeTechId" = technician."id"
  AND expense."status" IN (
    'PENDING',
    'PENDING_BRANCH_HEAD',
    'PENDING_SUPER_ADMIN',
    'PENDING_ASSIGNEE',
    'RESUBMITTED'
  )
  AND technician."isActive" = TRUE
  AND admin_user."isActive" = TRUE
  AND admin_user."role" = 'SUPER_ADMIN';
