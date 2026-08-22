-- AlterTable
ALTER TABLE "purchase_enquiries" ADD COLUMN IF NOT EXISTS "sourceQuotationId" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "purchase_enquiries_sourceQuotationId_key" ON "purchase_enquiries"("sourceQuotationId");

-- AddForeignKey
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'purchase_enquiries_sourceQuotationId_fkey'
  ) THEN
    ALTER TABLE "purchase_enquiries"
      ADD CONSTRAINT "purchase_enquiries_sourceQuotationId_fkey"
      FOREIGN KEY ("sourceQuotationId") REFERENCES "quotations"("id")
      ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;
