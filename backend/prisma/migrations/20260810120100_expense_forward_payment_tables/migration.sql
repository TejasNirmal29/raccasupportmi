-- Expense forward chain + payment close: columns, events, backfill

-- Human-readable expense number (nullable first for backfill)
ALTER TABLE "expense_reports" ADD COLUMN IF NOT EXISTS "expenseNo" TEXT;

ALTER TABLE "expense_reports" ADD COLUMN IF NOT EXISTS "assigneeUserId" TEXT;
ALTER TABLE "expense_reports" ADD COLUMN IF NOT EXISTS "assigneeTechId" TEXT;

ALTER TABLE "expense_reports" ADD COLUMN IF NOT EXISTS "paymentRef" TEXT;
ALTER TABLE "expense_reports" ADD COLUMN IF NOT EXISTS "paidAt" TIMESTAMP(3);
ALTER TABLE "expense_reports" ADD COLUMN IF NOT EXISTS "paidAmount" DECIMAL(10,2);
ALTER TABLE "expense_reports" ADD COLUMN IF NOT EXISTS "paymentMethod" "ExpensePaymentMethod";
ALTER TABLE "expense_reports" ADD COLUMN IF NOT EXISTS "paymentNote" TEXT;
ALTER TABLE "expense_reports" ADD COLUMN IF NOT EXISTS "paidById" TEXT;
ALTER TABLE "expense_reports" ADD COLUMN IF NOT EXISTS "paidByName" TEXT;

ALTER TABLE "expense_reports" ADD COLUMN IF NOT EXISTS "closedAt" TIMESTAMP(3);
ALTER TABLE "expense_reports" ADD COLUMN IF NOT EXISTS "closedById" TEXT;
ALTER TABLE "expense_reports" ADD COLUMN IF NOT EXISTS "closedByName" TEXT;
ALTER TABLE "expense_reports" ADD COLUMN IF NOT EXISTS "closeReason" TEXT;

-- Backfill expenseNo via id_counters EXP
INSERT INTO "id_counters" ("prefix", "lastValue")
VALUES ('EXP', 0)
ON CONFLICT ("prefix") DO NOTHING;

WITH numbered AS (
  SELECT id, ROW_NUMBER() OVER (ORDER BY "createdAt" ASC, id ASC) AS rn
  FROM "expense_reports"
  WHERE "expenseNo" IS NULL
),
updated AS (
  UPDATE "expense_reports" e
  SET "expenseNo" = 'EXP-' || LPAD(n.rn::text, 5, '0')
  FROM numbered n
  WHERE e.id = n.id
  RETURNING n.rn
)
UPDATE "id_counters"
SET "lastValue" = GREATEST(
  "lastValue",
  COALESCE((SELECT MAX(rn) FROM numbered), 0)
)
WHERE "prefix" = 'EXP';

ALTER TABLE "expense_reports" ALTER COLUMN "expenseNo" SET NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS "expense_reports_expenseNo_key" ON "expense_reports"("expenseNo");
CREATE INDEX IF NOT EXISTS "expense_reports_expenseNo_idx" ON "expense_reports"("expenseNo");
CREATE INDEX IF NOT EXISTS "expense_reports_paymentRef_idx" ON "expense_reports"("paymentRef");
CREATE INDEX IF NOT EXISTS "expense_reports_assigneeUserId_status_idx" ON "expense_reports"("assigneeUserId", "status");
CREATE INDEX IF NOT EXISTS "expense_reports_assigneeTechId_status_idx" ON "expense_reports"("assigneeTechId", "status");

-- Map legacy statuses into new workflow where helpful
UPDATE "expense_reports"
SET "status" = 'PENDING_PAYMENT'
WHERE "status" = 'APPROVED';

UPDATE "expense_reports"
SET "status" = 'PENDING_ASSIGNEE'
WHERE "status" IN ('PENDING', 'PENDING_BRANCH_HEAD', 'PENDING_SUPER_ADMIN', 'QUERY_RAISED', 'RESUBMITTED');

-- Backfill assignee for migrated pending rows so they appear in someone's inbox.
-- Prefer first active system admin; otherwise first active SUPER_ADMIN user.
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

-- FKs
DO $$ BEGIN
  ALTER TABLE "expense_reports"
    ADD CONSTRAINT "expense_reports_assigneeUserId_fkey"
    FOREIGN KEY ("assigneeUserId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  ALTER TABLE "expense_reports"
    ADD CONSTRAINT "expense_reports_assigneeTechId_fkey"
    FOREIGN KEY ("assigneeTechId") REFERENCES "technicians"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  ALTER TABLE "expense_reports"
    ADD CONSTRAINT "expense_reports_paidById_fkey"
    FOREIGN KEY ("paidById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  ALTER TABLE "expense_reports"
    ADD CONSTRAINT "expense_reports_closedById_fkey"
    FOREIGN KEY ("closedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;

CREATE TABLE IF NOT EXISTS "expense_assignment_events" (
  "id" TEXT NOT NULL,
  "expenseId" TEXT NOT NULL,
  "action" "ExpenseAssignmentAction" NOT NULL,
  "note" TEXT,
  "actorUserId" TEXT,
  "actorTechId" TEXT,
  "actorName" TEXT,
  "fromUserId" TEXT,
  "fromTechId" TEXT,
  "toUserId" TEXT,
  "toTechId" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "expense_assignment_events_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "expense_assignment_events_expenseId_createdAt_idx"
  ON "expense_assignment_events"("expenseId", "createdAt");

DO $$ BEGIN
  ALTER TABLE "expense_assignment_events"
    ADD CONSTRAINT "expense_assignment_events_expenseId_fkey"
    FOREIGN KEY ("expenseId") REFERENCES "expense_reports"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  ALTER TABLE "expense_assignment_events"
    ADD CONSTRAINT "expense_assignment_events_actorUserId_fkey"
    FOREIGN KEY ("actorUserId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  ALTER TABLE "expense_assignment_events"
    ADD CONSTRAINT "expense_assignment_events_actorTechId_fkey"
    FOREIGN KEY ("actorTechId") REFERENCES "technicians"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  ALTER TABLE "expense_assignment_events"
    ADD CONSTRAINT "expense_assignment_events_fromUserId_fkey"
    FOREIGN KEY ("fromUserId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  ALTER TABLE "expense_assignment_events"
    ADD CONSTRAINT "expense_assignment_events_fromTechId_fkey"
    FOREIGN KEY ("fromTechId") REFERENCES "technicians"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  ALTER TABLE "expense_assignment_events"
    ADD CONSTRAINT "expense_assignment_events_toUserId_fkey"
    FOREIGN KEY ("toUserId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  ALTER TABLE "expense_assignment_events"
    ADD CONSTRAINT "expense_assignment_events_toTechId_fkey"
    FOREIGN KEY ("toTechId") REFERENCES "technicians"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;
