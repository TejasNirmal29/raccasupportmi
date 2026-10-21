ALTER TABLE "purchase_orders"
  ADD COLUMN "sellerCompanyName" TEXT,
  ADD COLUMN "sellerAddress" TEXT,
  ADD COLUMN "sellerCity" TEXT,
  ADD COLUMN "sellerState" TEXT,
  ADD COLUMN "sellerPincode" TEXT,
  ADD COLUMN "sellerGstin" TEXT;

-- Freeze the company identity/address on existing POs. Existing billing fields
-- are the historical PO snapshot and must win; branch/settings values only fill
-- legacy gaps where the PO did not store a value.
UPDATE "purchase_orders" AS po
SET
  "sellerCompanyName" = COALESCE(NULLIF(BTRIM(po."billingCompanyName"), ''), NULLIF(BTRIM(settings."companyName"), ''), branch."name"),
  "sellerAddress" = COALESCE(NULLIF(BTRIM(po."billingAddress"), ''), NULLIF(BTRIM(branch."address"), ''), NULLIF(BTRIM(settings."companyAddress"), '')),
  "sellerCity" = COALESCE(NULLIF(BTRIM(po."billingCity"), ''), NULLIF(BTRIM(branch."city"), ''), NULLIF(BTRIM(settings."companyCity"), '')),
  "sellerState" = COALESCE(NULLIF(BTRIM(po."billingState"), ''), NULLIF(BTRIM(branch."state"), ''), NULLIF(BTRIM(settings."companyState"), '')),
  "sellerPincode" = COALESCE(NULLIF(BTRIM(po."billingPincode"), ''), NULLIF(BTRIM(branch."pincode"), ''), NULLIF(BTRIM(settings."companyPincode"), '')),
  "sellerGstin" = COALESCE(NULLIF(BTRIM(po."billingGstNumber"), ''), NULLIF(BTRIM(branch."gstin"), ''), NULLIF(BTRIM(settings."companyGstin"), ''))
FROM "branches" AS branch
LEFT JOIN "quotation_settings" AS settings ON settings."id" = 'default'
WHERE po."branchId" = branch."id";
