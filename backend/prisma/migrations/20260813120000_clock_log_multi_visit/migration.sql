-- Multi-visit attendance: multiple clock_logs segments per technician per day

CREATE TYPE "ClockSegmentKind" AS ENUM ('MORNING', 'VISIT');

ALTER TABLE "clock_logs" DROP CONSTRAINT IF EXISTS "clock_logs_technicianId_date_key";

ALTER TABLE "clock_logs" ADD COLUMN IF NOT EXISTS "kind" "ClockSegmentKind" NOT NULL DEFAULT 'MORNING';
ALTER TABLE "clock_logs" ADD COLUMN IF NOT EXISTS "placeName" TEXT;
ALTER TABLE "clock_logs" ADD COLUMN IF NOT EXISTS "sequence" INTEGER NOT NULL DEFAULT 1;

-- Existing rows are morning segments (defaults already applied)
UPDATE "clock_logs" SET "kind" = 'MORNING', "sequence" = 1 WHERE "kind" IS NULL OR "sequence" IS NULL;

CREATE INDEX IF NOT EXISTS "clock_logs_technicianId_date_idx" ON "clock_logs"("technicianId", "date");
