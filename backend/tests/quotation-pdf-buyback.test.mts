import assert from "node:assert/strict";
import { describe, it } from "node:test";
import PDFDocument from "pdfkit";

process.env.DATABASE_URL ??= "postgresql://localhost:5432/test";
const { renderQuotationBody } = await import("../src/modules/quotations/pdf/renderQuotationBody.mts");
const { registerQuotationPdfFonts } = await import("../src/modules/quotations/pdf/utils/pdfFonts.mts");

type TextCall = {
  text: string;
  x: number | undefined;
  y: number | undefined;
  options: Record<string, unknown> | undefined;
};

function createTrackedDoc() {
  const doc = new PDFDocument({ size: "A4", margin: 36, autoFirstPage: true });
  registerQuotationPdfFonts(doc);
  const textCalls: TextCall[] = [];
  const originalText = doc.text.bind(doc);

  doc.text = ((text: string, x?: any, y?: any, options?: any) => {
    const opts = typeof x === "object" ? x : options;
    const xPos = typeof x === "number" ? x : undefined;
    const yPos = typeof y === "number" ? y : undefined;
    textCalls.push({ text: String(text), x: xPos, y: yPos, options: opts });
    return originalText(text, x, y, options);
  }) as typeof doc.text;

  return { doc, textCalls };
}

function makeQuotationWithBuybacks(buybacks: any[]) {
  return {
    quoteNo: "QT-2026-001",
    issueDate: new Date("2026-01-15T00:00:00.000Z"),
    validUntil: new Date("2026-02-15T00:00:00.000Z"),
    status: "DRAFT",
    currency: "INR",
    subTotal: 50000,
    taxTotal: 9000,
    grandTotal: 59000,
    buybackTotal: 12500,
    payableAmount: 46500,
    terms: "Standard warranty applies.",
    notes: "",
    lineItems: [
      {
        description: "Workstation Desktop",
        hsnCode: "8471",
        quantity: 1,
        unitPrice: 50000,
        taxRate: 18,
        taxAmount: 9000,
        total: 59000,
      },
    ],
    buybacks,
    customer: {
      companyName: "Acme Corp",
      address: "123 Business Park",
      city: "Mumbai",
      state: "Maharashtra",
      pincode: "400001",
    },
  };
}

describe("quotation PDF buyback rendering", () => {
  it("wraps long buyback product names, SKUs, and remarks without ellipsis or overlap", () => {
    const { doc, textCalls } = createTrackedDoc();
    const longName =
      "Enterprise Rackmount Uninterruptible Power Supply 3000VA Online Double Conversion";
    const longSku = "UPS-APC-SRT3000RMXLI-NC-EXTENDED-2026";
    const longRemarks =
      "Includes external battery pack, rail kit, and network management card in working condition";

    const quotation = makeQuotationWithBuybacks([
      {
        productName: longName,
        sku: longSku,
        quantity: 2,
        remarks: longRemarks,
        totalCost: 8500,
      },
      {
        productName: "Old Office Laser Printer",
        sku: null,
        quantity: 1,
        remarks: "Minor paper tray wear",
        totalCost: 4000,
      },
    ]);

    renderQuotationBody({
      doc,
      pageW: doc.page.width - doc.page.margins.left - doc.page.margins.right,
      quotation: quotation as any,
      organization: { name: "Racca Infotech" } as any,
      letter: {} as any,
      redrawPageTop: () => doc.page.margins.top,
      customerLines: ["Acme Corp"],
      settings: {},
      documentType: "QUOTATION",
    });

    const firstEntryCall = textCalls.find((c) => c.text.includes("Buyback:") && c.text.includes("Enterprise Rackmount"));
    const firstQtyCall = textCalls.find((c) => c.text.trim() === "2");
    const firstAmountCall = textCalls.find((c) => c.text.startsWith("-") && c.text.includes("8,500"));
    const secondEntryCall = textCalls.find((c) => c.text.includes("Old Office Laser Printer"));
    const secondAmountCall = textCalls.find((c) => c.text.startsWith("-") && c.text.includes("4,000"));
    const separateBlockHeader = textCalls.find((c) => c.text === "Product Buyback / Exchange Credit");
    const netPayableCall = textCalls.find((c) => c.text.includes("46,500"));
    const amountInWordsCall = textCalls.find((c) => c.text.includes("Forty Six Thousand Five Hundred"));

    assert.equal(separateBlockHeader, undefined, "separate buyback block must not be rendered");
    assert.ok(firstEntryCall, "first buyback entry should be rendered in product table");
    assert.ok(firstQtyCall, "quantity should be rendered in table column");
    assert.ok(firstAmountCall, "first buyback amount should be rendered as negative");
    assert.notEqual(firstEntryCall.options?.ellipsis, true, "buyback entry must not use ellipsis truncation");

    assert.ok(secondEntryCall, "second buyback entry should be rendered in product table");
    assert.ok(secondAmountCall, "second buyback amount should be rendered as negative");
    assert.ok(netPayableCall, "net customer payable label should reflect single deduction (46,500)");
    assert.ok(amountInWordsCall, "amount in words should reflect payableAmount (46500)");

    assert.ok(
      (secondEntryCall.y ?? 0) > (firstEntryCall.y ?? 0) + 18,
      "second buyback entry must start below wrapped first entry",
    );
    assert.ok(
      (netPayableCall.y ?? 0) > (secondEntryCall.y ?? 0),
      "net customer payable must be below second entry",
    );
    assert.ok(
      (amountInWordsCall.y ?? 0) >= (netPayableCall.y ?? 0) + 16,
      "amount in words must not overlap net customer payable",
    );

    doc.end();
  });

  it("shows Customer Credit / Refund Due and aligns amount-in-words when buyback exceeds grandTotal", () => {
    const { doc, textCalls } = createTrackedDoc();
    const quotation = {
      ...makeQuotationWithBuybacks([
        {
          productName: "High-value Exchange Unit",
          sku: "EX-999",
          quantity: 1,
          remarks: "Exceeds invoice total",
          totalCost: 11000,
        },
      ]),
      subTotal: 10023,
      taxTotal: 0,
      grandTotal: 10023,
      buybackTotal: 11000,
      payableAmount: 0,
      lineItems: [
        {
          description: "Service Item",
          hsnCode: "9987",
          quantity: 1,
          unitPrice: 10023,
          taxRate: 0,
          taxAmount: 0,
          total: 10023,
        },
      ],
    };

    renderQuotationBody({
      doc,
      pageW: doc.page.width - doc.page.margins.left - doc.page.margins.right,
      quotation: quotation as any,
      organization: { name: "Racca Infotech" } as any,
      letter: {} as any,
      redrawPageTop: () => doc.page.margins.top,
      customerLines: ["Acme Corp"],
      settings: {},
      documentType: "QUOTATION",
    });

    assert.ok(
      textCalls.some((c) => c.text.includes("Customer Credit / Refund Due")),
      "PDF summary must show Customer Credit / Refund Due",
    );
    assert.ok(
      textCalls.some((c) => c.text.includes("977")),
      "PDF summary must show excess credit amount 977",
    );
    assert.ok(
      textCalls.some((c) => c.text.includes("Customer Credit / Refund Due (in words):")),
      "PDF amount-in-words label must reflect Customer Credit / Refund Due",
    );
    assert.ok(
      textCalls.some((c) => c.text.includes("Nine Hundred Seventy Seven")),
      "PDF amount-in-words must spell out excess credit 977",
    );

    doc.end();
  });
});
