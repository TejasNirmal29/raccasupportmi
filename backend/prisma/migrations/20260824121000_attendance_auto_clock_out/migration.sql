CREATE TABLE IF NOT EXISTS "attendance_settings" (
    "id" TEXT NOT NULL,
    "autoClockOutEnabled" BOOLEAN NOT NULL DEFAULT true,
    "autoClockOutTime" TEXT NOT NULL DEFAULT '18:00',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "attendance_settings_pkey" PRIMARY KEY ("id")
);

INSERT INTO "attendance_settings" ("id", "autoClockOutEnabled", "autoClockOutTime", "createdAt", "updatedAt")
VALUES ('default', true, '18:00', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
ON CONFLICT ("id") DO NOTHING;
