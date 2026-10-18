CREATE TABLE "iravya_procurement_requests" (
  "id" TEXT NOT NULL,
  "bidmi_request_id" TEXT NOT NULL,
  "request_code" TEXT NOT NULL,
  "customer_name" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "industry" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'SENT_TO_RIPL',
  "selected_tier" TEXT,
  "payload" JSONB NOT NULL,
  "offers" JSONB,
  "last_callback_error" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "iravya_procurement_requests_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "iravya_procurement_requests_bidmi_request_id_key"
  ON "iravya_procurement_requests"("bidmi_request_id");
CREATE INDEX "iravya_procurement_requests_status_updated_at_idx"
  ON "iravya_procurement_requests"("status", "updated_at");
CREATE INDEX "iravya_procurement_requests_request_code_idx"
  ON "iravya_procurement_requests"("request_code");
