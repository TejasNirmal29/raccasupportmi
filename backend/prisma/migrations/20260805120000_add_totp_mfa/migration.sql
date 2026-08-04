-- AlterTable
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "mfaEnabled" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "totpSecretEncrypted" TEXT;
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "mfaPendingSecretEncrypted" TEXT;
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "mfaBackupCodesJson" TEXT;
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "mfaEnabledAt" TIMESTAMP(3);

ALTER TABLE "technicians" ADD COLUMN IF NOT EXISTS "mfaEnabled" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "technicians" ADD COLUMN IF NOT EXISTS "totpSecretEncrypted" TEXT;
ALTER TABLE "technicians" ADD COLUMN IF NOT EXISTS "mfaPendingSecretEncrypted" TEXT;
ALTER TABLE "technicians" ADD COLUMN IF NOT EXISTS "mfaBackupCodesJson" TEXT;
ALTER TABLE "technicians" ADD COLUMN IF NOT EXISTS "mfaEnabledAt" TIMESTAMP(3);
