-- ExpenseReport workflow columns
ALTER TABLE "expense_reports" ADD COLUMN IF NOT EXISTS "queryTarget" "ExpenseQueryTarget";
ALTER TABLE "expense_reports" ADD COLUMN IF NOT EXISTS "currentLevel" INTEGER NOT NULL DEFAULT 1;

ALTER TABLE "expense_reports" ALTER COLUMN "status" SET DEFAULT 'PENDING_BRANCH_HEAD';

UPDATE "expense_reports"
SET "status" = 'PENDING_BRANCH_HEAD'
WHERE "status" = 'PENDING';

-- History
CREATE TABLE IF NOT EXISTS "expense_status_history" (
    "id" TEXT NOT NULL,
    "expenseId" TEXT NOT NULL,
    "fromStatus" "ExpenseStatus",
    "toStatus" "ExpenseStatus" NOT NULL,
    "changedByUserId" TEXT,
    "changedByTechId" TEXT,
    "changedByName" TEXT,
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "expense_status_history_pkey" PRIMARY KEY ("id")
);

-- Comments
CREATE TABLE IF NOT EXISTS "expense_comments" (
    "id" TEXT NOT NULL,
    "expenseId" TEXT NOT NULL,
    "userId" TEXT,
    "techId" TEXT,
    "authorName" TEXT,
    "authorRole" TEXT,
    "body" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "expense_comments_pkey" PRIMARY KEY ("id")
);

-- Attachments
CREATE TABLE IF NOT EXISTS "expense_attachments" (
    "id" TEXT NOT NULL,
    "expenseId" TEXT NOT NULL,
    "commentId" TEXT,
    "kind" "ExpenseAttachmentKind" NOT NULL DEFAULT 'ORIGINAL',
    "fileName" TEXT NOT NULL,
    "filePath" TEXT NOT NULL,
    "mimeType" TEXT,
    "fileSize" INTEGER,
    "uploadedByUserId" TEXT,
    "uploadedByTechId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "expense_attachments_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "expense_status_history_expenseId_createdAt_idx"
  ON "expense_status_history"("expenseId", "createdAt");
CREATE INDEX IF NOT EXISTS "expense_comments_expenseId_createdAt_idx"
  ON "expense_comments"("expenseId", "createdAt");
CREATE INDEX IF NOT EXISTS "expense_attachments_expenseId_idx"
  ON "expense_attachments"("expenseId");

ALTER TABLE "expense_status_history"
  DROP CONSTRAINT IF EXISTS "expense_status_history_expenseId_fkey";
ALTER TABLE "expense_status_history"
  ADD CONSTRAINT "expense_status_history_expenseId_fkey"
  FOREIGN KEY ("expenseId") REFERENCES "expense_reports"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "expense_status_history"
  DROP CONSTRAINT IF EXISTS "expense_status_history_changedByUserId_fkey";
ALTER TABLE "expense_status_history"
  ADD CONSTRAINT "expense_status_history_changedByUserId_fkey"
  FOREIGN KEY ("changedByUserId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "expense_status_history"
  DROP CONSTRAINT IF EXISTS "expense_status_history_changedByTechId_fkey";
ALTER TABLE "expense_status_history"
  ADD CONSTRAINT "expense_status_history_changedByTechId_fkey"
  FOREIGN KEY ("changedByTechId") REFERENCES "technicians"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "expense_comments"
  DROP CONSTRAINT IF EXISTS "expense_comments_expenseId_fkey";
ALTER TABLE "expense_comments"
  ADD CONSTRAINT "expense_comments_expenseId_fkey"
  FOREIGN KEY ("expenseId") REFERENCES "expense_reports"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "expense_comments"
  DROP CONSTRAINT IF EXISTS "expense_comments_userId_fkey";
ALTER TABLE "expense_comments"
  ADD CONSTRAINT "expense_comments_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "expense_comments"
  DROP CONSTRAINT IF EXISTS "expense_comments_techId_fkey";
ALTER TABLE "expense_comments"
  ADD CONSTRAINT "expense_comments_techId_fkey"
  FOREIGN KEY ("techId") REFERENCES "technicians"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "expense_attachments"
  DROP CONSTRAINT IF EXISTS "expense_attachments_expenseId_fkey";
ALTER TABLE "expense_attachments"
  ADD CONSTRAINT "expense_attachments_expenseId_fkey"
  FOREIGN KEY ("expenseId") REFERENCES "expense_reports"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "expense_attachments"
  DROP CONSTRAINT IF EXISTS "expense_attachments_commentId_fkey";
ALTER TABLE "expense_attachments"
  ADD CONSTRAINT "expense_attachments_commentId_fkey"
  FOREIGN KEY ("commentId") REFERENCES "expense_comments"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "expense_attachments"
  DROP CONSTRAINT IF EXISTS "expense_attachments_uploadedByUserId_fkey";
ALTER TABLE "expense_attachments"
  ADD CONSTRAINT "expense_attachments_uploadedByUserId_fkey"
  FOREIGN KEY ("uploadedByUserId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "expense_attachments"
  DROP CONSTRAINT IF EXISTS "expense_attachments_uploadedByTechId_fkey";
ALTER TABLE "expense_attachments"
  ADD CONSTRAINT "expense_attachments_uploadedByTechId_fkey"
  FOREIGN KEY ("uploadedByTechId") REFERENCES "technicians"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Copy existing receiptUrl[] into ExpenseAttachment ORIGINAL rows
INSERT INTO "expense_attachments" (
  "id", "expenseId", "kind", "fileName", "filePath", "createdAt"
)
SELECT
  concat('att_', e."id", '_', gs.i::text),
  e."id",
  'ORIGINAL'::"ExpenseAttachmentKind",
  coalesce(nullif(split_part(e."receiptUrl"[gs.i], '/', -1), ''), concat('receipt-', gs.i)),
  e."receiptUrl"[gs.i],
  e."createdAt"
FROM "expense_reports" e
CROSS JOIN LATERAL generate_series(1, coalesce(array_length(e."receiptUrl", 1), 0)) AS gs(i)
WHERE coalesce(array_length(e."receiptUrl", 1), 0) > 0
  AND NOT EXISTS (
    SELECT 1 FROM "expense_attachments" a
    WHERE a."expenseId" = e."id" AND a."filePath" = e."receiptUrl"[gs.i]
  );
