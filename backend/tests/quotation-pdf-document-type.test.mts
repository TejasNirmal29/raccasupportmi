import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  quotationPdfDocumentTitle,
  quotationPdfShowsAddressCards,
  quotationPdfShowsBankDetails,
  quotationPdfUsesCustomerAddress,
} from "../src/modules/quotations/pdf/document-type.mts";
import { resolveTableDensity } from "../src/modules/quotations/pdf/table-density.mts";

describe("quotation PDF document variants", () => {
  it("keeps the existing layout for Proforma Invoice and adds its own heading", () => {
    assert.equal(quotationPdfDocumentTitle("PROFORMA_INVOICE"), "PROFORMA INVOICE");
    assert.equal(quotationPdfUsesCustomerAddress("PROFORMA_INVOICE"), false);
    assert.equal(quotationPdfShowsAddressCards("PROFORMA_INVOICE"), true);
    assert.equal(quotationPdfShowsBankDetails("PROFORMA_INVOICE"), true);
  });

  it("uses the customer address in the seller-address space and removes lower address/bank sections for quotation", () => {
    assert.equal(quotationPdfDocumentTitle("QUOTATION"), "QUOTATION");
    assert.equal(quotationPdfUsesCustomerAddress("QUOTATION"), true);
    assert.equal(quotationPdfShowsAddressCards("QUOTATION"), false);
    assert.equal(quotationPdfShowsBankDetails("QUOTATION"), false);
  });

  it("uses compact table metrics for Quotation without changing Proforma Invoice", () => {
    const standard = {
      bodySize: 9,
      headerSize: 9,
      pad: 4,
      rowMin: 15,
      lineGap: 1,
    };
    assert.deepEqual(resolveTableDensity(8, true, standard), {
      bodySize: standard.bodySize,
      headerSize: standard.headerSize,
      pad: 2,
      rowMin: 10,
      lineGap: 0,
    });
    assert.deepEqual(resolveTableDensity(8, false, standard), {
      bodySize: 8.5,
      headerSize: 8.5,
      pad: 3.5,
      rowMin: 15,
      lineGap: 0.75,
    });
  });
});
