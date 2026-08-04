-- Soft-delete–aware list/filter indexes for quotations
CREATE INDEX IF NOT EXISTS "quotations_isDeleted_status_issueDate_idx"
  ON "quotations"("isDeleted", "status", "issueDate");

CREATE INDEX IF NOT EXISTS "quotations_isDeleted_createdAt_idx"
  ON "quotations"("isDeleted", "createdAt" DESC);
