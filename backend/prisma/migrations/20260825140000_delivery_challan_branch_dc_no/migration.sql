-- Branch-scoped DC numbers: each branch has its own DC-0001, DC-0002, … series.

DROP INDEX IF EXISTS "delivery_challans_dcNo_key";

CREATE UNIQUE INDEX "delivery_challans_branchId_dcNo_key"
  ON "delivery_challans"("branchId", "dcNo");

-- Seed per-branch counters from existing DC-NNNN values.
INSERT INTO "id_counters" ("prefix", "lastValue")
SELECT
  'DC-' || d."branchId",
  COALESCE(
    MAX(CAST(REGEXP_REPLACE(d."dcNo", '^DC-(\d+)$', '\1') AS INTEGER)),
    0
  )
FROM "delivery_challans" d
WHERE d."dcNo" ~ '^DC-\d+$'
GROUP BY d."branchId"
ON CONFLICT ("prefix") DO UPDATE
SET "lastValue" = GREATEST("id_counters"."lastValue", EXCLUDED."lastValue");
