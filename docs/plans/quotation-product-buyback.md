# Quotation Product Buyback

Add buyback to quotation creation and editing. Users can record old products and agreed credits, then show the adjusted customer payable in the quotation and Customer PO while keeping new-product prices unchanged.

## Agreed behavior
- A quotation may contain multiple different buyback products.
- Each buyback has an editable old-product name, optional SKU, total credit amount, quantity, and optional remarks. Quantity does not multiply the total credit.
- Support catalog selection and custom products. Users can change the selected catalog Product ID and edit the buyback snapshot fields without changing the catalog Product master.
- Add, edit, and remove buyback entries like quotation product lines. Drafts can be edited directly. Recalculate payable immediately in the UI and validate/save totals on the server.
- Keep buyback separate from discounts. Prevent negative payable amounts and duplicate credit application. Allocate the full quote buyback to exactly one selected Customer PO; other POs linked to that quote receive no credit.
- Display every buyback entry and the deduction in the quotation PDF. The quote UI and Customer PO should show the same saved calculation.
- No separate buyback approval/rejection workflow or buyback-specific permissions. Keep existing quotation approval behavior unchanged.
- Keep collection status linked to each buyback, including collected-by and collected-at. Do not change stock, create inventory movements, or add sellable inventory. Use existing authorization and audit conventions.
- Sent quotations require an explicit quotation revision for buyback edits. Existing POs are not automatically updated. Changes after PO conversion require an explicit PO revision.
- Keep credit one-time. No recurring-billing module was found in the backend.

## Calculation example
- Product taxable value ₹1,00,000 + GST ₹18,000 = invoice total ₹1,18,000.
- Buyback total credit ₹20,000 gives customer payable ₹98,000.
- Keep invoice total and buyback credit as separate saved values. Reject negative amounts and credit greater than invoice total.
- The requested post-GST credit behavior is a product requirement. A CA must approve GST treatment before production tax invoices use it.

## Current implementation findings
- **Schema:** `backend/prisma/schema.prisma:1524-1600` defines `Quotation`; `:1646-1680` defines `QuotationLineItem`; `:1824-1855` defines `Product`. No buyback schema exists. Quotation line quantity is Decimal(12,3), and productId is optional. Buyback must not be modeled as a negative product line.
- **APIs and validation:** quotation DTOs are in `backend/src/modules/quotations/dto.mts:107-139`; routes in `router.mts:82-257`; create/update persistence in `service.mts:706-721,1074-1153`.
- **Totals:** `backend/src/modules/quotations/gst.mts:108-130` calculates line GST and quote totals. Existing `grandTotal` should remain the pre-buyback invoice total. Store summed buyback credit and separate amount due. Existing calculations use rounding helpers, so new buyback arithmetic should use precise decimal money math.
- **UI and exports:** quotation form is `frontend/src/views/SuperAdmin/Quotations/QuotationForm/index.jsx:327-1218`; pricing summary is `PricingSummary.jsx:90-112`; review is `ReviewStep.jsx:81`; view is `QuotationView/index.jsx:555-660`. PDF/Excel use `export-gst-totals.mts:18-61`, `pdf/generateQuotationPDF.mts`, and `excel/generateQuotationExcel.mts`.
- **Customer PO and Vendor PO:** `CustomerPurchaseOrder.quotationId` is indexed but not unique (`backend/prisma/schema.prisma:2244-2245,2267-2270`). The API allows multiple active POs linked to one quotation (`backend/src/modules/customer-pos/service.mts:760-830,856-922,1099-1133`). `seedLinesFromQuotation` copies full product quantities each time (`:673-734`) without subtracting quantities already ordered on earlier POs. Vendor PO links are in `backend/src/modules/purchase-orders/service.mts:825` and `repository.mts:153`. Buyback is requested in the Customer PO only. Existing POs must remain snapshots and must not update automatically. A one-time buyback therefore needs an explicit allocation rule across multiple POs.
- **Permissions and audit:** quotation approval checks are in `backend/src/modules/quotations/permissions.mts:93`. Keep its current behavior. Do not add buyback-specific approval, rejection, or permissions. Record collection actor/time and revisions through existing audit and authorization conventions.
- **Database:** local read-only `npm run migrate:status:dev` reports `racca` at `localhost:5432`, 102 migrations found and schema up to date. No production database was queried. Timestamped additive Prisma migrations are the established pattern.
- **Feasibility:** YES. It requires buyback item persistence, API validation, server calculation, quotation UI, PDF/Customer PO rendering, one-time PO allocation, collection audit data, a migration, and regression tests.
- **Existing PO quantity risk:** The current service permits multiple POs per quotation and copies the full quote quantities each time. This creates a separate product over-allocation risk. It is out of scope for this buyback plan and should be tracked as a separate fix.

## Proposed data and API shape
Use `QuotationBuybackItem` rows for multiple old products. Each row includes quotationId, optional productId, copied/editable productName and SKU, totalCost, quantity, remarks, and collection status/actor/time. Use `onDelete: SetNull` for the optional Product relation so snapshots survive catalog deletion. Do not add buyback approval fields or buyback-specific permission checks.

Customer PO conversion lets the user select one PO to receive the full buyback credit. A database uniqueness constraint and transaction guard ensure only one PO can receive it per quotation, including concurrent conversion attempts. Other POs receive no credit. The snapshot does not update existing POs. Any later buyback change requires an explicit PO revision.

```json
{
  "buybacks": [
    {
      "productId": "optional-existing-product-id",
      "productName": "Dell Latitude 5420",
      "sku": "DL-5420",
      "totalCost": "20000.00",
      "quantity": "1",
      "remarks": "Optional"
    }
  ]
}
```
The server validates each entry and computes the sum of `totalCost`. It returns the saved invoice total, credit, and payable amount. Editing a buyback does not update Product fields.

## GST review boundary
CBIC Rule 27 covers supplies where consideration is not wholly in money and provides an open-market-value hierarchy with an old-for-new exchange example. The requested post-GST credit display must be checked against Racca's actual transaction with its CA before production tax invoices use it. [CBIC Valuation Rules](https://cbic-gst.gov.in/valuation-rules.html)

## Test plan
- Add/edit/remove multiple buyback entries in draft; select/change catalog Product ID; edit name, SKU, quantity, total amount, and remarks; support custom products; verify Product master unchanged.
- Verify total amount is not multiplied by quantity and UI preview matches server-saved invoice total, credit, and payable.
- Reject malformed, negative, and excessive credit; verify GST on/off, intra/interstate, discounts, TOTAL pricing mode, and legacy quotes.
- Preserve existing quotation approval tests and confirm no separate buyback approval/rejection or permission is introduced.
- Verify collection status/by/at and audit without any stock or inventory movement changes.
- Verify sent-quotation revision and post-PO revision behavior; ensure existing POs do not update automatically.
- Verify repeated quotation update/conversion cannot duplicate credit. Verify exactly one selected Customer PO receives the full credit, all other linked POs receive none, and concurrent allocation attempts cannot both succeed. Check quote PDF displays every buyback entry and deduction and each Customer PO matches its snapshot.
- Test transaction rollback and migration compatibility with existing records.

## Implementation plan
1. Confirm GST treatment with Racca's CA before production tax invoices use it.
2. Add a child buyback-item model and additive migration, plus a unique one-time credit allocation for one selected Customer PO.
3. Add quotation create/edit/remove UI with immediate preview and server-calculated persistence.
4. Render every saved buyback entry and deduction in the quotation PDF and display the saved calculation in quote UI/Customer PO.
5. Record collection details under existing authorization/audit behavior. Preserve existing quotation approval behavior.
6. Add focused regression and conversion tests, then run Prisma generation, backend typecheck/tests/build, frontend build, migration compatibility review, and local end-to-end checks.

No code, tests, or migrations have been changed. Production migration and deployment are outside this plan.







