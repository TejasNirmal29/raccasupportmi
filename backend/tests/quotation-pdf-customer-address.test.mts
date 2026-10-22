import assert from "node:assert/strict";
import { before, describe, it } from "node:test";
import type { QuotationPdfContext } from "../src/modules/quotations/interface.mts";

process.env.DATABASE_URL ??=
  "postgresql://test:test@127.0.0.1:5432/racca_test?schema=public";

let buildQuotationCustomerAddressLines: typeof import("../src/modules/quotations/export-dataBuilders.mts").buildQuotationCustomerAddressLines;
let buildQuoteMetaCells: typeof import("../src/modules/quotations/export-dataBuilders.mts").buildQuoteMetaCells;

const quotation = {
  quoteNo: "QUO-TEST-001",
  issueDate: new Date("2026-10-22T00:00:00.000Z"),
  validUntil: new Date("2026-11-01T00:00:00.000Z"),
  status: "DRAFT",
  placeOfSupply: "Maharashtra",
  billingCity: "Nashik",
  billingState: "Maharashtra",
  billingPincode: "400000",
  billingCompanyName: "Billing Customer Pvt. Ltd.",
  billingAddress: "Office 12, Business Park",
  billingGstNumber: "27AAHCR6518E1ZB",
  customer: {
    companyName: "Example Customer Pvt. Ltd.",
    city: "Old City",
    pocName: "Private Contact",
    address: "Street details to omit",
    gstNumber: "27ABCDE1234F1Z5",
  },
} as QuotationPdfContext["quotation"];

before(async () => {
  const exportData = await import("../src/modules/quotations/export-dataBuilders.mts");
  buildQuotationCustomerAddressLines = exportData.buildQuotationCustomerAddressLines;
  buildQuoteMetaCells = exportData.buildQuoteMetaCells;
});

describe("quotation PDF compact metadata and buyer address", () => {
  it("shows the saved billing company and city/state/PIN, without street or contact details", () => {
    assert.deepEqual(buildQuotationCustomerAddressLines(quotation), [
      "Billing Customer Pvt. Ltd.",
      "Nashik, Maharashtra - 400000",
    ]);
  });

  it("keeps Place of Supply but omits Tax Type and Currency from the Quotation PDF metadata", () => {
    const cells = buildQuoteMetaCells(quotation, {
      gstEnabled: true,
      includeTaxType: false,
      includeCurrency: false,
    });

    assert.deepEqual(
      cells.map((cell) => cell.label),
      ["Quotation No.", "Dated", "Valid Until", "Place of Supply"],
    );
  });

  it("keeps Place of Supply visible when GST is disabled for a Quotation", () => {
    const cells = buildQuoteMetaCells(quotation, {
      gstEnabled: false,
      includePlaceOfSupply: true,
      includeCurrency: false,
    });

    assert.ok(cells.some((cell) => cell.label === "Place of Supply"));
    assert.ok(!cells.some((cell) => cell.label === "Tax Type"));
    assert.ok(!cells.some((cell) => cell.label === "Currency"));
  });

  it("keeps Tax Type and Currency available to the Proforma Invoice and Excel defaults", () => {
    const labels = buildQuoteMetaCells(quotation, { gstEnabled: true }).map(
      (cell) => cell.label,
    );
    assert.ok(labels.includes("Tax Type"));
    assert.ok(labels.includes("Currency"));
  });
});
