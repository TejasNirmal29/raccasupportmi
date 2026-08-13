-- Place name captured at clock-out (evening / closing a segment)
ALTER TABLE "clock_logs" ADD COLUMN IF NOT EXISTS "clockOutPlaceName" TEXT;
