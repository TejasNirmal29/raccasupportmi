/**
 * Recalculate CGST/SGST/IGST for quotations that were saved with the old
 * interstate bug (company GST code compared to billing state name).
 *
 * Usage: npx tsx scripts/recalc-quotation-gst.mts
 */
import pg from "pg";
import { computeQuotationTotals } from "../src/modules/quotations/gst.mts";

const client = new pg.Client({
  connectionString:
    process.env.DATABASE_URL ||
    "postgresql://postgres:Tejas12345@localhost:5432/racca",
});

await client.connect();

const settings = await client.query(
  `SELECT "companyGstState" FROM quotation_settings LIMIT 1`,
);
const companyGstState = settings.rows[0]?.companyGstState ?? null;

const quotes = await client.query(`
  SELECT q.id, q."quoteNo", q."billingGstNumber", q."placeOfSupply", q."billingState",
         c."gstNumber" as customer_gst
  FROM quotations q
  JOIN customers c ON c.id = q."customerId"
  WHERE q."isDeleted" = false
  ORDER BY q."quoteNo"
`);

let fixed = 0;
for (const q of quotes.rows) {
  const linesRes = await client.query(
    `SELECT description, "lineType", sku, uom, "hsnSac",
            quantity::float, "unitPrice"::float, "discountPercent"::float, "gstRate"::float,
            "warrantyMonths", "warrantyNotes"
     FROM quotation_line_items
     WHERE "quotationId" = $1
     ORDER BY "sortOrder"`,
    [q.id],
  );

  const totals = computeQuotationTotals(
    linesRes.rows.map((li) => ({
      lineType: li.lineType === "CONFIG" ? "CONFIG" : "PRODUCT",
      description: li.description,
      sku: li.sku,
      uom: li.uom,
      hsnSac: li.hsnSac,
      quantity: li.quantity,
      unitPrice: li.unitPrice,
      discountPercent: li.discountPercent,
      gstRate: li.gstRate,
      warrantyMonths: li.warrantyMonths,
      warrantyNotes: li.warrantyNotes,
    })),
    {
      companyGstState,
      customerGstNumber: q.billingGstNumber || q.customer_gst,
      placeOfSupply: q.placeOfSupply || q.billingState,
    },
  );

  await client.query("BEGIN");
  try {
    await client.query(
      `UPDATE quotations SET
         subtotal = $2, "discountTotal" = $3,
         "cgstAmount" = $4, "sgstAmount" = $5, "igstAmount" = $6,
         "taxTotal" = $7, "grandTotal" = $8, "isInterState" = $9,
         "updatedAt" = NOW()
       WHERE id = $1`,
      [
        q.id,
        totals.subtotal,
        totals.discountTotal,
        totals.cgstAmount,
        totals.sgstAmount,
        totals.igstAmount,
        totals.taxTotal,
        totals.grandTotal,
        totals.isInterState,
      ],
    );

    for (const [idx, li] of totals.lineItems.entries()) {
      const row = linesRes.rows[idx];
      if (!row) continue;
      await client.query(
        `UPDATE quotation_line_items SET
           "taxableAmount" = $2, cgst = $3, sgst = $4, igst = $5, "lineTotal" = $6
         WHERE "quotationId" = $1 AND "sortOrder" = $7`,
        [
          q.id,
          li.taxableAmount,
          li.cgst,
          li.sgst,
          li.igst,
          li.lineTotal,
          idx,
        ],
      );
    }
    await client.query("COMMIT");
    fixed += 1;
    console.log(
      `${q.quoteNo}: ${totals.isInterState ? "IGST" : "CGST+SGST"} tax=${totals.taxTotal} grand=${totals.grandTotal}`,
    );
  } catch (err) {
    await client.query("ROLLBACK");
    console.error(`${q.quoteNo} failed:`, err);
  }
}

console.log(`Recalculated ${fixed} quotation(s).`);
await client.end();
