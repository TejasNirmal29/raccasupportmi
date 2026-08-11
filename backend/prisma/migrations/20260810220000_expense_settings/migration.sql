-- Expense workflow settings singleton

CREATE TABLE IF NOT EXISTS "expense_settings" (
    "id" TEXT NOT NULL DEFAULT 'default',
    "defaultPaymentRoute" TEXT NOT NULL DEFAULT 'ACCOUNTS',
    "allowSaSelfPay" BOOLEAN NOT NULL DEFAULT true,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "expense_settings_pkey" PRIMARY KEY ("id")
);

INSERT INTO "expense_settings" ("id", "defaultPaymentRoute", "allowSaSelfPay", "updatedAt")
VALUES ('default', 'ACCOUNTS', true, CURRENT_TIMESTAMP)
ON CONFLICT ("id") DO NOTHING;
