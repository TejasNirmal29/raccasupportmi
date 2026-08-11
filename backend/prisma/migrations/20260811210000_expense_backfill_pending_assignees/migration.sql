-- Repair orphaned PENDING_ASSIGNEE expenses that have no assignee after the
-- forward/payment workflow migration (legacy status remap without assignee).

UPDATE "expense_reports" e
SET "assigneeUserId" = (
  SELECT u.id
  FROM "users" u
  WHERE u."isActive" = true
    AND u."role" = 'SUPER_ADMIN'
  ORDER BY u."isSystemAdmin" DESC, u."createdAt" ASC
  LIMIT 1
)
WHERE e."status" = 'PENDING_ASSIGNEE'
  AND e."assigneeUserId" IS NULL
  AND e."assigneeTechId" IS NULL
  AND EXISTS (
    SELECT 1
    FROM "users" u
    WHERE u."isActive" = true
      AND u."role" = 'SUPER_ADMIN'
  );
