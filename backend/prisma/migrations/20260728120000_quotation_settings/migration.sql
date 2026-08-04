-- Safe additive migration: quotation company / template settings (singleton)

CREATE TABLE IF NOT EXISTS "quotation_settings" (
    "id" TEXT NOT NULL DEFAULT 'default',
    "companyName" TEXT,
    "companyAddress" TEXT,
    "companyCity" TEXT,
    "companyState" TEXT,
    "companyPincode" TEXT,
    "companyPhone" TEXT,
    "companyEmail" TEXT,
    "companyGstin" TEXT,
    "companyGstState" TEXT,
    "pan" TEXT,
    "bankName" TEXT,
    "bankAccount" TEXT,
    "ifsc" TEXT,
    "defaultTerms" TEXT,
    "defaultUom" TEXT DEFAULT 'NOS',
    "defaultValidityDays" INTEGER NOT NULL DEFAULT 30,
    "defaultWarranty" TEXT,
    "defaultDelivery" TEXT,
    "introText" TEXT,
    "closingText" TEXT,
    "signatoryName" TEXT,
    "signatoryTitle" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "quotation_settings_pkey" PRIMARY KEY ("id")
);

-- Seed singleton row if missing (idempotent)
INSERT INTO "quotation_settings" ("id", "defaultUom", "defaultValidityDays", "updatedAt")
VALUES ('default', 'NOS', 30, CURRENT_TIMESTAMP)
ON CONFLICT ("id") DO NOTHING;
