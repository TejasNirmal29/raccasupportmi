-- Allow Super Admin (users) to clock in/out using the same clock_logs table.
-- Exactly one of technicianId / userId is expected (enforced in application code).

ALTER TABLE "clock_logs" ALTER COLUMN "technicianId" DROP NOT NULL;

ALTER TABLE "clock_logs" ADD COLUMN "userId" TEXT;

CREATE INDEX "clock_logs_userId_idx" ON "clock_logs"("userId");
CREATE INDEX "clock_logs_userId_date_idx" ON "clock_logs"("userId", "date");
CREATE INDEX "clock_logs_userId_isOpen_idx" ON "clock_logs"("userId", "isOpen");

ALTER TABLE "clock_logs" ADD CONSTRAINT "clock_logs_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
