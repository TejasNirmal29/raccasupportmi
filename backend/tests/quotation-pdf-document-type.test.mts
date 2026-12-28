import assert from "node:assert/strict";
import { describe, it } from "node:test";
import PDFDocument from "pdfkit";
import {
  quotationPdfDocumentTitle,
  quotationPdfShowsAddressCards,
  quotationPdfShowsBankDetails,
  quotationPdfUsesCustomerAddress,
} from "../src/modules/quotations/pdf/document-type.mts";
import { resolveTableDensity } from "../src/modules/quotations/pdf/table-density.mts";
import { registerQuotationPdfFonts } from "../src/modules/quotations/pdf/utils/pdfFonts.mts";

process.env.DATABASE_URL ??= "postgresql://localhost:5432/test";

const { renderQuotationBody } = await import(
  "../src/modules/quotations/pdf/renderQuotationBody.mts"
);

describe("quotation PDF document variants", () => {
  it("shows bank details for Proforma Invoice and hides them for Quotation", () => {
    assert.equal(quotationPdfDocumentTitle("PROFORMA_INVOICE"), "PROFORMA INVOICE");
    assert.equal(quotationPdfDocumentTitle("QUOTATION"), "QUOTATION");

    for (const type of ["PROFORMA_INVOICE", "QUOTATION"] as const) {
      assert.equal(quotationPdfUsesCustomerAddress(type), false);
      assert.equal(quotationPdfShowsAddressCards(type), true);
    }
    assert.equal(quotationPdfShowsBankDetails("PROFORMA_INVOICE"), true);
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

  it("renders saved subject after address section and before table for both QUOTATION and PROFORMA_INVOICE", () => {
    const subjectText = "Annual Maintenance Contract";

    for (const documentType of ["QUOTATION", "PROFORMA_INVOICE"] as const) {
      const doc = new PDFDocument({ size: "A4", margin: 36 });
      registerQuotationPdfFonts(doc as any);
      const textCalls: Array<{ text: string; y: number }> = [];
      const originalText = doc.text.bind(doc);
      doc.text = ((text: string, x?: number, y?: number, options?: unknown) => {
        if (typeof text === "string" && typeof y === "number") {
          textCalls.push({ text, y });
        }
        return originalText(text, x as number, y as number, options as any);
      }) as typeof doc.text;

      renderQuotationBody({
        doc: doc as any,
        documentType,
        pageW: doc.page.width - 72,
        quotation: {
          quoteNumber: "QT-2026-001",
          issueDate: new Date("2026-01-01T00:00:00Z"),
          createdAt: new Date("2026-01-01T00:00:00Z"),
          customer: { companyName: "Acme Corp" },
          quoteDate: new Date("2026-01-01T00:00:00Z"),
          validUntil: new Date("2026-01-31T00:00:00Z"),
          currency: "INR",
          gstEnabled: true,
          subtotal: 1000,
          taxTotal: 180,
          grandTotal: 1180,
          lineItems: [
            {
              description: "Server Support",
              qty: 1,
              unitPrice: 1000,
              taxRate: 18,
              lineTotal: 1180,
            },
          ],
        } as any,
        organization: { name: "Racca Infotech" } as any,
        letter: { subject: subjectText, defaultUom: "Nos" } as any,
        redrawPageTop: () => 36,
        customerLines: ["Acme Corp"],
        settings: {} as any,
      });

      const expectedTitle = quotationPdfDocumentTitle(documentType);
      const subjectCall = textCalls.find((c) => c.text.includes(subjectText));
      const titleCall = textCalls.find((c) => c.text === expectedTitle);
      const addressCall = textCalls.find((c) => c.text.includes("Acme Corp"));
      const tableCall = textCalls.find((c) => c.text.includes("Server Support"));

      assert.ok(subjectCall, `Expected subject to be rendered for ${documentType}`);
      assert.ok(titleCall, `Expected title ${expectedTitle} to be rendered for ${documentType}`);
      assert.ok(addressCall, `Expected customer address to be rendered for ${documentType}`);
      assert.ok(tableCall, `Expected table item to be rendered for ${documentType}`);
      assert.ok(
        titleCall.y < addressCall.y && addressCall.y < subjectCall.y && subjectCall.y < tableCall.y,
        `Expected title (${titleCall.y}) < address (${addressCall.y}) < subject (${subjectCall.y}) < table (${tableCall.y}) for ${documentType}`,
      );
      doc.end();
    }
  });

  it("maps saved quotation notes into letter.subject and generates PDFs for both document types", async () => {
    const { buildExportContext } = await import(
      "../src/modules/quotations/letter-common.mts"
    );
    const { toPdfContext, resolveLetterContent } = await import(
      "../src/modules/quotations/quotation-letter-common.mts"
    );
    const { generateQuotationPdf } = await import(
      "../src/modules/quotations/export-pdf.mts"
    );

    const savedSubject = "UNMISTAKABLE_SAVED_SUBJECT_2026";
    const quotation = {
      id: "q-1",
      quoteNo: "QT-2026-099",
      status: "DRAFT",
      issueDate: new Date("2026-01-15T00:00:00Z"),
      validUntil: new Date("2026-02-15T00:00:00Z"),
      notes: savedSubject,
      currency: "INR",
      gstEnabled: true,
      subtotal: 1000,
      discountTotal: 0,
      cgstAmount: 90,
      sgstAmount: 90,
      igstAmount: 0,
      taxTotal: 180,
      grandTotal: 1180,
      buybackTotal: 0,
      payableAmount: 1180,
      customer: {
        id: "c-1",
        companyName: "Acme Corp",
      },
      lineItems: [
        {
          id: "li-1",
          description: "Server Support",
          qty: 1,
          unitPrice: 1000,
          taxRate: 18,
          lineTotal: 1180,
          sortOrder: 0,
        },
      ],
      buybacks: [],
    } as any;
    const settings = {
      companyName: "Racca Infotech",
      companyGstState: "27",
      gstEnabled: true,
    } as any;

    const exportCtx = buildExportContext(quotation, settings);
    const pdfCtx = toPdfContext(exportCtx);
    const letter = resolveLetterContent(pdfCtx);
    assert.equal(letter.subject, savedSubject);

    for (const documentType of ["QUOTATION", "PROFORMA_INVOICE"] as const) {
      const buf = await generateQuotationPdf(exportCtx, documentType);
      assert.ok(Buffer.isBuffer(buf) && buf.length > 0, `Expected non-empty PDF buffer for ${documentType}`);
      assert.equal(buf.subarray(0, 5).toString("ascii"), "%PDF-");
    }
  });

  it("omits bank details from QUOTATION while retaining PAN and Proforma Invoice bank details", () => {
    const renderAndCollectText = (documentType: "QUOTATION" | "PROFORMA_INVOICE") => {
      const doc = new PDFDocument({ size: "A4", margin: 36 });
      registerQuotationPdfFonts(doc as any);
      const textCalls: string[] = [];
      const originalText = doc.text.bind(doc);
      doc.text = ((text: string, x?: number, y?: number, options?: unknown) => {
        if (typeof text === "string") {
          textCalls.push(text);
        }
        return originalText(text, x as number, y as number, options as any);
      }) as typeof doc.text;

      renderQuotationBody({
        doc: doc as any,
        documentType,
        pageW: doc.page.width - 72,
        quotation: {
          quoteNumber: "QT-2026-003",
          issueDate: new Date("2026-01-01T00:00:00Z"),
          createdAt: new Date("2026-01-01T00:00:00Z"),
          customer: { companyName: "Acme Corp" },
          quoteDate: new Date("2026-01-01T00:00:00Z"),
          validUntil: new Date("2026-01-31T00:00:00Z"),
          currency: "INR",
          gstEnabled: true,
          subtotal: 1000,
          taxTotal: 180,
          grandTotal: 1180,
          lineItems: [
            {
              description: "Server Support",
              qty: 1,
              unitPrice: 1000,
              taxRate: 18,
              lineTotal: 1180,
            },
          ],
        } as any,
        organization: { name: "Racca Infotech" } as any,
        letter: { defaultUom: "Nos" } as any,
        redrawPageTop: () => 36,
        customerLines: ["Acme Corp"],
        settings: {
          bankName: "HDFC Bank",
          bankAccount: "1234567890",
          bankIfsc: "HDFC0001234",
          bankBranch: "Mumbai Main",
          pan: "AAACR1234A",
        } as any,
      });

      return textCalls.join("\n");
    };

    const quotationText = renderAndCollectText("QUOTATION");
    assert.ok(!quotationText.includes("HDFC Bank"));
    assert.ok(!quotationText.includes("1234567890"));
    assert.ok(quotationText.includes("AAACR1234A"));

    const proformaText = renderAndCollectText("PROFORMA_INVOICE");
    assert.ok(proformaText.includes("HDFC Bank"));
    assert.ok(proformaText.includes("1234567890"));
    assert.ok(proformaText.includes("AAACR1234A"));
  });
});
