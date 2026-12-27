import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { buildQuotationSubjectPdfFilename } from "./quotationSubjectPdfFilename.js";

describe("buildQuotationSubjectPdfFilename", () => {
  const quotationFallback = "Acme Corp Quote 25-12-2026 - Quotation.pdf";
  const proformaFallback = "Acme Corp Quote 25-12-2026 - Proforma Invoice.pdf";

  it("uses distinct - Quotation.pdf and - Proforma Invoice.pdf suffixes for saved subject", () => {
    assert.equal(
      buildQuotationSubjectPdfFilename(
        "Annual AMC Renewal",
        quotationFallback,
        "QUOTATION",
      ),
      "Annual AMC Renewal - Quotation.pdf",
    );
    assert.equal(
      buildQuotationSubjectPdfFilename(
        "Annual AMC Renewal",
        proformaFallback,
        "PROFORMA_INVOICE",
      ),
      "Annual AMC Renewal - Proforma Invoice.pdf",
    );
  });

  it("preserves Unicode and strips invalid filename characters", () => {
    assert.equal(
      buildQuotationSubjectPdfFilename(
        'Supply: Server / Rack "Pro" — ₹50k?',
        quotationFallback,
        "QUOTATION",
      ),
      "Supply Server Rack Pro — ₹50k - Quotation.pdf",
    );
  });

  it("avoids duplicate .pdf suffix", () => {
    assert.equal(
      buildQuotationSubjectPdfFilename(
        "Existing Name.PDF",
        proformaFallback,
        "PROFORMA_INVOICE",
      ),
      "Existing Name - Proforma Invoice.pdf",
    );
  });

  it("falls back to customer/date filename when subject is empty or unusable", () => {
    for (const blank of [null, undefined, "", "   ", '///:**?"<>|', "..."]) {
      assert.equal(
        buildQuotationSubjectPdfFilename(blank, quotationFallback),
        quotationFallback,
      );
      assert.equal(
        buildQuotationSubjectPdfFilename(blank, proformaFallback),
        proformaFallback,
      );
    }
  });

  it("maps quotation.notes (list row and detail API shape) for both document types", () => {
    const listRow = {
      id: 1,
      quoteNo: "QT-001",
      notes: "Annual AMC Renewal",
    };
    const detailQuotation = {
      id: 2,
      quoteNo: "QT-002",
      notes: "Firewall Supply & Setup",
    };

    assert.equal(
      buildQuotationSubjectPdfFilename(
        listRow.notes,
        quotationFallback,
        "QUOTATION",
      ),
      "Annual AMC Renewal - Quotation.pdf",
    );
    assert.equal(
      buildQuotationSubjectPdfFilename(
        detailQuotation.notes,
        proformaFallback,
        "PROFORMA_INVOICE",
      ),
      "Firewall Supply & Setup - Proforma Invoice.pdf",
    );
  });
});
