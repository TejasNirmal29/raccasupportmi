import assert from "node:assert/strict";
import { validateHeaderValue } from "node:http";
import { describe, it } from "node:test";
import {
  attachmentContentDisposition,
  buildQuotationSubjectPdfFilename,
} from "../src/lib/export-filename.mts";
import { quotationPdfDocumentTitle } from "../src/modules/quotations/pdf/document-type.mts";

describe("quotation PDF subject filename", () => {
  it("encodes Unicode subjects in Content-Disposition with a valid ASCII fallback", () => {
    const filename = buildQuotationSubjectPdfFilename(
      "ग्राहक प्रस्ताव",
      "fallback.pdf",
    );
    const disposition = attachmentContentDisposition(filename);

    assert.match(disposition, /^attachment; filename="[\x20-\x7E]+"; filename\*=UTF-8''/);
    assert.match(disposition, /filename\*=UTF-8''%E0%A4%/);
    assert.doesNotThrow(() =>
      validateHeaderValue("Content-Disposition", disposition),
    );
  });

  it("uses the saved subject as filename for both QUOTATION and PROFORMA_INVOICE while keeping distinct document titles", () => {
    const subject = "Annual Maintenance Contract 2026";
    const quotationFilename = buildQuotationSubjectPdfFilename(
      subject,
      "Acme Quote 23-12-2026 - Quotation.pdf",
    );
    const proformaFilename = buildQuotationSubjectPdfFilename(
      subject,
      "Acme Quote 23-12-2026 - Proforma Invoice.pdf",
    );

    assert.equal(quotationFilename, "Annual Maintenance Contract 2026.pdf");
    assert.equal(proformaFilename, "Annual Maintenance Contract 2026.pdf");
    assert.equal(quotationPdfDocumentTitle("QUOTATION"), "QUOTATION");
    assert.equal(
      quotationPdfDocumentTitle("PROFORMA_INVOICE"),
      "PROFORMA INVOICE",
    );
  });

  it("sanitizes unsafe filename characters, control chars, and whitespace while preserving readable Unicode", () => {
    assert.equal(
      buildQuotationSubjectPdfFilename(
        '  Server/Rack: "AMC" *2026*\t\n<Phase 1>?|  ',
        "fallback.pdf",
      ),
      "ServerRack AMC 2026 Phase 1.pdf",
    );
    assert.equal(
      buildQuotationSubjectPdfFilename(
        "Café ₹50,000 — AMC\u0000\u001F...",
        "fallback.pdf",
      ),
      "Café ₹50,000 — AMC.pdf",
    );
    assert.equal(
      buildQuotationSubjectPdfFilename("Existing Name.PDF", "fallback.pdf"),
      "Existing Name.pdf",
    );
  });

  it("falls back to the existing safe filename when subject is empty, blank, or only unsafe characters", () => {
    const downloadFallback = "Acme Quote 23-12-2026 - Proforma Invoice.pdf";
    const previewFallback = "Quotation Preview.pdf";

    for (const blank of [null, undefined, "", "   \t\n  ", "///***::..."]) {
      assert.equal(
        buildQuotationSubjectPdfFilename(blank, downloadFallback),
        downloadFallback,
      );
      assert.equal(
        buildQuotationSubjectPdfFilename(blank, previewFallback),
        previewFallback,
      );
    }
  });
});
