-- Quotation follow-up / validity-ending in-app notification types
ALTER TYPE "NotificationType" ADD VALUE IF NOT EXISTS 'QUOTATION_FOLLOW_UP';
ALTER TYPE "NotificationType" ADD VALUE IF NOT EXISTS 'QUOTATION_VALIDITY_ENDING';
