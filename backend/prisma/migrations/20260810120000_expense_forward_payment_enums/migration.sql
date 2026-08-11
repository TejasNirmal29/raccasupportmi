-- Expense forward chain + payment close: new enum values (commit before use)

ALTER TYPE "ExpenseStatus" ADD VALUE IF NOT EXISTS 'PENDING_ASSIGNEE';
ALTER TYPE "ExpenseStatus" ADD VALUE IF NOT EXISTS 'PENDING_PAYMENT';
ALTER TYPE "ExpenseStatus" ADD VALUE IF NOT EXISTS 'PAID';
ALTER TYPE "ExpenseStatus" ADD VALUE IF NOT EXISTS 'CLOSED';

DO $$ BEGIN
  CREATE TYPE "ExpensePaymentMethod" AS ENUM ('BANK_TRANSFER', 'UPI', 'CHEQUE', 'CASH', 'OTHER');
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
  CREATE TYPE "ExpenseAssignmentAction" AS ENUM (
    'ASSIGN',
    'ACCEPT',
    'FORWARD',
    'REJECT',
    'FINAL_APPROVE',
    'SEND_TO_SA',
    'PAYMENT_CLOSE',
    'CANCEL_CLOSE'
  );
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;
