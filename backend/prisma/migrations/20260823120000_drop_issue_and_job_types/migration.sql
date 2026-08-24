-- Drop issue type / job type from tickets (keep ticket rows)
ALTER TABLE "tickets" DROP CONSTRAINT IF EXISTS "tickets_issueTypeId_fkey";
ALTER TABLE "tickets" DROP CONSTRAINT IF EXISTS "tickets_jobTypeId_fkey";
DROP INDEX IF EXISTS "tickets_issueTypeId_idx";
DROP INDEX IF EXISTS "tickets_jobTypeId_idx";
ALTER TABLE "tickets" DROP COLUMN IF EXISTS "issueTypeId";
ALTER TABLE "tickets" DROP COLUMN IF EXISTS "jobTypeId";
ALTER TABLE "tickets" DROP COLUMN IF EXISTS "otherJobType";

DROP TABLE IF EXISTS "issue_types";
DROP TABLE IF EXISTS "job_types";
