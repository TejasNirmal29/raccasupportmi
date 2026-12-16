BEGIN;

-- Block concurrent writes while preflighting, normalizing, and creating the unique index.
LOCK TABLE customer_purchase_orders IN SHARE ROW EXCLUSIVE MODE;

-- Preflight: abort if any active CustomerPurchaseOrder has a blank poNumber or duplicate trimmed poNumber.
DO $$
DECLARE
  v_blank_ids TEXT;
  v_dup_summary TEXT;
BEGIN
  SELECT string_agg(id, ', ' ORDER BY id)
    INTO v_blank_ids
    FROM customer_purchase_orders
   WHERE "isDeleted" = false
     AND btrim("poNumber") = '';

  IF v_blank_ids IS NOT NULL THEN
    RAISE EXCEPTION 'Cannot enforce active poNumber uniqueness: blank active poNumber found on CustomerPurchaseOrder IDs: %', v_blank_ids;
  END IF;

  SELECT string_agg(format('poNumber=%L (ids: %s)', trimmed_po, ids), '; ' ORDER BY trimmed_po)
    INTO v_dup_summary
    FROM (
      SELECT btrim("poNumber") AS trimmed_po,
             string_agg(id, ', ' ORDER BY id) AS ids
        FROM customer_purchase_orders
       WHERE "isDeleted" = false
       GROUP BY btrim("poNumber")
      HAVING count(*) > 1
    ) duplicates;

  IF v_dup_summary IS NOT NULL THEN
    RAISE EXCEPTION 'Cannot enforce active poNumber uniqueness: duplicate active trimmed poNumber(s) found: %', v_dup_summary;
  END IF;
END $$;

-- Normalize leading/trailing whitespace on active PO numbers only.
UPDATE customer_purchase_orders
   SET "poNumber" = btrim("poNumber")
 WHERE "isDeleted" = false
   AND btrim("poNumber") <> "poNumber";

-- Create global active-only unique partial index on poNumber.
CREATE UNIQUE INDEX "customer_purchase_orders_poNumber_active_key"
  ON "customer_purchase_orders"("poNumber")
  WHERE "isDeleted" = false;

COMMIT;
