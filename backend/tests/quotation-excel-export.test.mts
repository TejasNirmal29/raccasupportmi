import assert from "node:assert/strict";
import { describe, it, before } from "node:test";
import ExcelJS from "exceljs";
import type { IQuotationSettings } from "../src/modules/quotations/settings.service.mts";

const TEST_TERMS =
  "Terms of Sale\n\nPricing is valid until the expiry date shown on this quote unless otherwise stated.";

process.env.DATABASE_URL ??=
  "postgresql://test:test@127.0.0.1:5432/racca_test?schema=public";

let buildPreviewQuotation: typeof import("../src/modules/quotations/letter-common.mts").buildPreviewQuotation;
let buildExportContext: typeof import("../src/modules/quotations/letter-common.mts").buildExportContext;
let generateQuotationExcel: typeof import("../src/modules/quotations/export-excel.mts").generateQuotationExcel;
let safeCellValue: typeof import("../src/modules/quotations/excel/sheets/excelSheet.mts").safeCellValue;
let buildQuoteMetaCells: typeof import("../src/modules/quotations/export-dataBuilders.mts").buildQuoteMetaCells;

function buildSettings(overrides: Partial<IQuotationSettings> = {}): IQuotationSettings {
  return {
    id: "default",
    companyName: "Racca Infotech",
    companyAddress: "123 Sample Road",
    companyCity: "Bengaluru",
    companyState: "Karnataka",
    companyPincode: "560001",
    companyPhone: "080-12345678",
    companyEmail: "hello@raccainfotech.com",
    companyGstin: "29ABCDE1234F1Z5",
    companyGstState: "29",
    pan: "ABCDE1234F",
    bankName: null,
    bankAccount: null,
    ifsc: null,
    bankBranch: null,
    bankAccountName: null,
    swift: null,
    bankAccounts: [],
    upiQrPath: null,
    logoPath: null,
    headerBannerPath: null,
    letterheadPath: null,
    footerImagePath: null,
    signatureImagePath: null,
    stampImagePath: null,
    defaultTerms: TEST_TERMS,
    termsPresets: {
      IT: "",
      ELV: "",
      NETWORKING: "",
      SOFTWARE: "",
    },
    defaultUom: "No.",
    defaultValidityDays: 7,
    defaultWarranty: null,
    defaultDelivery: null,
    introText: "Your quote is ready for review.",
    closingText: "Thank you for your business.",
    signatoryName: "Signatory",
    signatoryTitle: "Manager",
    website: null,
    defaultCurrency: "INR",
    defaultGstRate: 18,
    gstEnabled: true,
    showSkuHsn: true,
    showUom: true,
    showDiscount: true,
    reverseCharge: false,
    salespersonDefaultId: null,
    pdfTemplate: {},
    excelTemplate: {},
    notificationSettings: {
      onQuoteSent: [],
      onQuoteAccepted: [],
    },
    createdAt: new Date("2026-01-01T00:00:00.000Z"),
    updatedAt: new Date("2026-01-01T00:00:00.000Z"),
    ...overrides,
  };
}

function cellText(value: ExcelJS.CellValue): string {
  return typeof value === "string" ? value : typeof value === "number" ? String(value) : "";
}

async function parseWorkbook(buffer: Buffer): Promise<ExcelJS.Workbook> {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buffer);
  return wb;
}

before(async () => {
  const letter = await import("../src/modules/quotations/letter-common.mts");
  buildPreviewQuotation = letter.buildPreviewQuotation;
  buildExportContext = letter.buildExportContext;
  const exportData = await import("../src/modules/quotations/export-dataBuilders.mts");
  buildQuoteMetaCells = exportData.buildQuoteMetaCells;
  const excel = await import("../src/modules/quotations/export-excel.mts");
  generateQuotationExcel = excel.generateQuotationExcel;
  const sheet = await import("../src/modules/quotations/excel/sheets/excelSheet.mts");
  safeCellValue = sheet.safeCellValue;
});

describe("quotation Excel export", () => {
  it("uses government-based tax type wording when GST is enabled", () => {
    const quotation = buildPreviewQuotation(buildSettings());
    const cells = buildQuoteMetaCells(quotation, { gstEnabled: true });
    assert.equal(cells.find((cell) => cell.label === "Tax Type")?.value, "As per the government");

    const nonGstCells = buildQuoteMetaCells(quotation, { gstEnabled: false });
    assert.equal(nonGstCells.some((cell) => cell.label === "Tax Type"), false);
  });

  it("escapes formula-like text, including control-whitespace prefixes", () => {
    for (const value of ["=1+1", "+1", "-1", "@SUM(A1:A2)", "\t=1+1", "\r+1", "\n@SUM(A1:A2)"]) {
      assert.equal(safeCellValue(value), `'${value}`);
    }
    assert.equal(safeCellValue("Regular text"), "Regular text");
  });

  it("generates a non-empty xlsx workbook (ZIP magic bytes)", async () => {
    const quotation = buildPreviewQuotation(buildSettings());
    const context = buildExportContext(quotation, buildSettings());

    const buffer = await generateQuotationExcel(context);

    assert.ok(Buffer.isBuffer(buffer));
    assert.ok(buffer.length > 0, "workbook must not be empty");
    // XLSX files are ZIP archives — check the PK\x03\x04 signature.
    assert.equal(buffer.slice(0, 2).toString("latin1"), "PK");
  });

  it("renders with GST disabled (mirrors PDF export context)", async () => {
    const settings = buildSettings({ gstEnabled: false });
    const quotation = buildPreviewQuotation(settings);
    const context = buildExportContext(quotation, settings);

    const buffer = await generateQuotationExcel(context);

    assert.ok(buffer.length > 0);
    assert.equal(buffer.slice(0, 2).toString("latin1"), "PK");
  });

  it("includes selected purchase price and internal note columns", async () => {
    const settings = buildSettings();
    const quotation = buildPreviewQuotation(settings);
    quotation.lineItems[0]!.purchasePrice = 7500;
    quotation.lineItems[0]!.internalNote = "Internal margin note";
    const context = buildExportContext(quotation, settings);
    context.excelColumns = {
      showPurchasePrice: true,
      showInternalNote: true,
      lineItemColumns: ["sl", "description", "purchasePrice", "internalNote"],
    };

    const buffer = await generateQuotationExcel(context);
    const ws = (await parseWorkbook(buffer)).worksheets[0]!;
    assert.equal(cellText(ws.getCell(2, 3).value), "Purchase Price");
    assert.equal(cellText(ws.getCell(2, 4).value), "Internal Notes");
    assert.equal(ws.getCell(3, 3).value, 7500);
    assert.equal(ws.getCell(3, 4).value, "Internal margin note");
  });

  it("renders a real spreadsheet with selected line-item columns", async () => {
    const settings = buildSettings();
    const quotation = buildPreviewQuotation(settings);
    const context = buildExportContext(quotation, settings);

    const buffer = await generateQuotationExcel(context);
    const wb = await parseWorkbook(buffer);
    const ws = wb.worksheets[0];

    assert.ok(ws, "workbook must contain a worksheet");
    assert.equal(ws.name, "Quotation");
    assert.notEqual(ws.views[0]?.state, "frozen");
    assert.equal(ws.views[0]?.ySplit, undefined);

    // Title cell
    assert.equal(cellText(ws.getCell(1, 1).value), "Line items");

    // Table header row (labels verified against PDF counterparts)
    const headerCells: string[] = [];
    let headerRow = -1;
    ws.eachRow((row, rowNumber) => {
      if (cellText(row.getCell(1).value) === "Sr.No") {
        headerRow = rowNumber;
        for (let c = 1; c <= 9; c++) headerCells.push(cellText(row.getCell(c).value));
      }
    });
    assert.notEqual(headerRow, -1, "must find the Sr.No header row");
    assert.deepEqual(headerCells, [
      "Sr.No",
      "Description",
      "SKU / HSN",
      "Qty",
      "UOM",
      "Rate",
      "Disc. %",
      "GST %",
      "Amount",
    ]);

    // Line item — description lives in column 2 of the data row
    let foundDescription = false;
    let descriptionRow = -1;
    ws.eachRow((row, rowNumber) => {
      const text = cellText(row.getCell(2).value);
      if (text.includes("Sample product line item")) {
        foundDescription = true;
        descriptionRow = rowNumber;
      }
    });
    assert.ok(foundDescription, "must contain the sample line item description");
    assert.equal(ws.getCell(descriptionRow, 1).value, 1, "first line item has Sr.No = 1");
    assert.equal(ws.getCell(descriptionRow, 4).value, 1, "quantity is 1");
    assert.equal(Number(ws.getCell(descriptionRow, 6).value), 10000, "rate is 10000");
    assert.equal(Number(ws.getCell(descriptionRow, 7).value), 0, "discount is 0");
    assert.equal(Number(ws.getCell(descriptionRow, 8).value), 18, "GST is 18");
    assert.equal(Number(ws.getCell(descriptionRow, 9).value), 10000, "amount is 10000");

    // No freeze panes: line items remain directly filterable.
    const view = ws.views?.[0];
    assert.notEqual(view?.state, "frozen");
    assert.equal(view?.ySplit, undefined);
  });

  it("includes Purchase Total Amount (purchasePrice * quantity) and Purchase Grand Total in Excel only when selected", async () => {
    const settings = buildSettings();
    const quotation = buildPreviewQuotation(settings);
    quotation.lineItems = [
      {
        ...quotation.lineItems[0]!,
        quantity: 3,
        purchasePrice: 450,
      },
      {
        ...quotation.lineItems[0]!,
        description: "Second item",
        quantity: 2,
        purchasePrice: 125.5,
      },
    ];

    const withColCtx = buildExportContext(quotation, settings);
    withColCtx.excelColumns = {
      showPurchasePrice: false,
      showPurchaseTotalAmount: true,
      showInternalNote: false,
      lineItemColumns: ["sl", "description", "qty", "purchaseTotalAmount"],
    };
    const withColBuf = await generateQuotationExcel(withColCtx);
    const withColWb = await parseWorkbook(withColBuf);
    const withColWs = withColWb.getWorksheet("Quotation")!;

    let headerRow = -1;
    let dataRow = -1;
    withColWs.eachRow((row, rowNumber) => {
      if (cellText(row.getCell(1).value) === "Sr.No") headerRow = rowNumber;
      if (cellText(row.getCell(2).value).includes("Sample product line item")) dataRow = rowNumber;
    });
    assert.ok(headerRow > 0, "header row found");
    assert.ok(dataRow > headerRow, "data row found");
    assert.equal(cellText(withColWs.getCell(headerRow, 4).value), "Purchase Total Amount");
    assert.equal(Number(withColWs.getCell(dataRow, 4).value), 1350);
    assert.match(withColWs.getCell(dataRow, 4).numFmt ?? "", /₹#,##0/);

    const grandTotalRow = dataRow + 2;
    const purchaseGrandTotalRow = grandTotalRow + 1;
    assert.equal(withColWs.rowCount, purchaseGrandTotalRow, "Excel ends with Grand Total and Purchase Grand Total rows");
    assert.equal(cellText(withColWs.getCell(grandTotalRow, 2).value), "Grand Total");
    assert.equal(Number(withColWs.getCell(grandTotalRow, 3).value), Number(quotation.grandTotal));
    assert.match(withColWs.getCell(grandTotalRow, 3).numFmt ?? "", /₹#,##0/);
    assert.equal(cellText(withColWs.getCell(purchaseGrandTotalRow, 3).value), "Purchase Grand Total");
    assert.equal(Number(withColWs.getCell(purchaseGrandTotalRow, 4).value), 1601);
    assert.match(withColWs.getCell(purchaseGrandTotalRow, 4).numFmt ?? "", /₹#,##0/);

    const withoutColCtx = buildExportContext(quotation, settings);
    withoutColCtx.excelColumns = {
      showPurchasePrice: false,
      showPurchaseTotalAmount: false,
      showInternalNote: false,
      lineItemColumns: ["sl", "description", "qty", "amount"],
    };
    const withoutColBuf = await generateQuotationExcel(withoutColCtx);
    const withoutColWb = await parseWorkbook(withoutColBuf);
    const withoutColWs = withoutColWb.getWorksheet("Quotation")!;
    let foundHeader = false;
    let foundPurchaseGrandTotal = false;
    withoutColWs.eachRow((row) => {
      row.eachCell((cell) => {
        if (cellText(cell.value) === "Purchase Total Amount") foundHeader = true;
        if (cellText(cell.value) === "Purchase Grand Total") foundPurchaseGrandTotal = true;
      });
    });
    assert.equal(foundHeader, false, "Purchase Total Amount must be absent when not selected");
    assert.equal(foundPurchaseGrandTotal, false, "Purchase Grand Total must be absent when Purchase Total Amount is not selected");
    assert.equal(withoutColWs.rowCount, grandTotalRow, "Excel ends with normal Grand Total when Purchase Total Amount is not selected");
    assert.equal(cellText(withoutColWs.getCell(grandTotalRow, 3).value), "Grand Total");
    assert.equal(Number(withoutColWs.getCell(grandTotalRow, 4).value), Number(quotation.grandTotal));
  });

  it("aligns Grand Total under Amount when Purchase Total Amount is also selected", async () => {
    const settings = buildSettings();
    const quotation = buildPreviewQuotation(settings);
    quotation.lineItems = [
      {
        ...quotation.lineItems[0]!,
        quantity: 3,
        purchasePrice: 450,
      },
    ];
    const ctx = buildExportContext(quotation, settings);
    ctx.excelColumns = {
      showPurchasePrice: false,
      showPurchaseTotalAmount: true,
      showInternalNote: false,
      lineItemColumns: ["sl", "description", "qty", "amount", "purchaseTotalAmount"],
    };

    const buf = await generateQuotationExcel(ctx);
    const wb = await parseWorkbook(buf);
    const ws = wb.getWorksheet("Quotation")!;

    let headerRow = -1;
    let grandTotalRow = -1;
    let purchaseGrandTotalRow = -1;
    ws.eachRow((row, rowNumber) => {
      if (cellText(row.getCell(1).value) === "Sr.No") headerRow = rowNumber;
      row.eachCell((cell) => {
        if (cellText(cell.value) === "Grand Total") grandTotalRow = rowNumber;
        if (cellText(cell.value) === "Purchase Grand Total") purchaseGrandTotalRow = rowNumber;
      });
    });

    assert.ok(headerRow > 0, "header row found");
    assert.ok(grandTotalRow > headerRow, "Grand Total row found");
    assert.ok(purchaseGrandTotalRow > grandTotalRow, "Purchase Grand Total row found");

    let amountCol = -1;
    let purchaseTotalCol = -1;
    ws.getRow(headerRow).eachCell((cell, colNumber) => {
      if (cellText(cell.value) === "Amount") amountCol = colNumber;
      if (cellText(cell.value) === "Purchase Total Amount") purchaseTotalCol = colNumber;
    });
    assert.ok(amountCol > 0, "Amount column found");
    assert.ok(purchaseTotalCol > amountCol, "Purchase Total Amount column found after Amount");

    assert.equal(cellText(ws.getCell(grandTotalRow, amountCol - 1).value), "Grand Total");
    assert.equal(Number(ws.getCell(grandTotalRow, amountCol).value), Number(quotation.grandTotal));
    assert.equal(ws.getCell(grandTotalRow, purchaseTotalCol).value, null);

    assert.equal(cellText(ws.getCell(purchaseGrandTotalRow, purchaseTotalCol - 1).value), "Purchase Grand Total");
    assert.equal(Number(ws.getCell(purchaseGrandTotalRow, purchaseTotalCol).value), 1350);
  });

  it("renders visible label and numeric value for Purchase Grand Total when Purchase Total Amount is the only column", async () => {
    const settings = buildSettings();
    const quotation = buildPreviewQuotation(settings);
    quotation.lineItems = [
      {
        ...quotation.lineItems[0]!,
        quantity: 2,
        purchasePrice: 500,
      },
    ];
    const ctx = buildExportContext(quotation, settings);
    ctx.excelColumns = {
      showPurchasePrice: false,
      showPurchaseTotalAmount: true,
      showInternalNote: false,
      lineItemColumns: ["purchaseTotalAmount"],
    };

    const buf = await generateQuotationExcel(ctx);
    const wb = await parseWorkbook(buf);
    const ws = wb.getWorksheet("Quotation")!;

    let headerRow = -1;
    let grandTotalRow = -1;
    let purchaseGrandTotalRow = -1;
    ws.eachRow((row, rowNumber) => {
      if (cellText(row.getCell(1).value) === "Purchase Total Amount") headerRow = rowNumber;
      if (cellText(row.getCell(1).value) === "Grand Total") grandTotalRow = rowNumber;
      if (cellText(row.getCell(1).value) === "Purchase Grand Total") purchaseGrandTotalRow = rowNumber;
    });

    assert.ok(headerRow > 0, "Purchase Total Amount header found in col 1");
    assert.ok(grandTotalRow > headerRow, "Grand Total label visible in col 1");
    assert.ok(purchaseGrandTotalRow > grandTotalRow, "Purchase Grand Total label visible in col 1");
    assert.equal(Number(ws.getCell(grandTotalRow, 2).value), Number(quotation.grandTotal));
    assert.equal(Number(ws.getCell(purchaseGrandTotalRow, 2).value), 1000);
  });

  it("includes both Purchase Price and Purchase Total Amount when combined purchase columns are selected, and excludes them from PDF", async () => {
    const settings = buildSettings();
    const quotation = buildPreviewQuotation(settings);
    quotation.lineItems = [
      {
        ...quotation.lineItems[0]!,
        quantity: 3,
        purchasePrice: 400,
      },
    ];
    const ctx = buildExportContext(quotation, settings);
    ctx.excelColumns = {
      showPurchasePrice: true,
      showPurchaseTotalAmount: true,
      showInternalNote: false,
      lineItemColumns: ["sl", "description", "qty", "amount", "purchasePrice", "purchaseTotalAmount"],
    };

    const buf = await generateQuotationExcel(ctx);
    const wb = await parseWorkbook(buf);
    const ws = wb.getWorksheet("Quotation")!;

    let headerRow = -1;
    let purchasePriceCol = -1;
    let purchaseTotalCol = -1;
    ws.eachRow((row, rowNumber) => {
      row.eachCell((cell, colNumber) => {
        if (cellText(cell.value) === "Purchase Price") {
          headerRow = rowNumber;
          purchasePriceCol = colNumber;
        }
        if (cellText(cell.value) === "Purchase Total Amount") {
          purchaseTotalCol = colNumber;
        }
      });
    });

    assert.ok(headerRow > 0, "Purchase Price header found");
    assert.ok(purchaseTotalCol > purchasePriceCol, "Purchase Total Amount follows Purchase Price");
    assert.equal(Number(ws.getCell(headerRow + 1, purchasePriceCol).value), 400);
    assert.equal(Number(ws.getCell(headerRow + 1, purchaseTotalCol).value), 1200);

    const { getInvoiceTableHeaders } = await import("../src/modules/quotations/export-dataBuilders.mjs");
    const pdfHeaders = getInvoiceTableHeaders(true);
    assert.equal(pdfHeaders.includes("Purchase Price"), false);
    assert.equal(pdfHeaders.includes("Purchase Total Amount"), false);
  });

  it("renders buyback rows as negative lines and uses payableAmount for amount-in-words (GST on and off)", async () => {
    const settings = buildSettings();
    const quotation = buildPreviewQuotation(settings);
    const qAny = quotation as any;
    qAny.grandTotal = 11800;
    qAny.buybackTotal = 1800;
    qAny.payableAmount = 10000;
    qAny.buybacks = [
      {
        productName: "Old Router",
        sku: "RTR-OLD",
        quantity: 2,
        totalCost: -1000,
        remarks: "Working condition",
      },
      {
        productName: "Old Switch",
        sku: "",
        quantity: 1,
        totalCost: 800,
        remarks: "",
      },
    ];

    for (const gstEnabled of [true, false]) {
      settings.gstEnabled = gstEnabled;
      const ctx = buildExportContext(quotation, settings);
      ctx.gstEnabled = gstEnabled;
      const buf = await generateQuotationExcel(ctx);
      const wb = await parseWorkbook(buf);
      const ws = wb.getWorksheet("Quotation")!;

      const rowsText: string[] = [];
      let amountInWordsText = "";
      let netPayableFound = false;
      let buybackCreditFound = false;
      let grandTotalCount = 0;
      let negativeRouterFound = false;
      let negativeSwitchFound = false;

      ws.eachRow((row) => {
        const vals: string[] = [];
        row.eachCell((cell) => vals.push(cellText(cell.value)));
        const joined = vals.join(" | ");
        rowsText.push(joined);

        if (vals.some((v) => v.includes("Buyback: Old Router - Working condition"))) {
          assert.ok(vals.includes("RTR-OLD"), "SKU should appear in buyback row");
          assert.ok(vals.includes("-1000"), "Negative buyback amount should appear");
          negativeRouterFound = true;
        }
        if (vals.some((v) => v.includes("Buyback: Old Switch"))) {
          assert.ok(vals.includes("-800"), "Positive input should be normalized to negative credit");
          negativeSwitchFound = true;
        }
        if (vals.some((v) => v === (gstEnabled ? "Grand Total" : "Total"))) {
          const expectedGross = gstEnabled ? 11800 : 10000;
          assert.ok(vals.some((v) => Number(v) === expectedGross), `Gross total should equal ${expectedGross}, got: ${joined}`);
          grandTotalCount += 1;
        }
        if (vals.some((v) => v.includes("Buyback Credit"))) {
          assert.ok(vals.some((v) => Number(v) === -1800), `Buyback Credit should equal -1800, got: ${joined}`);
          buybackCreditFound = true;
        }
        if (vals.some((v) => v.includes("Net Customer Payable"))) {
          assert.ok(vals.some((v) => Number(v) === 10000), `Net Customer Payable should equal 10000, got: ${joined}`);
          netPayableFound = true;
        }
        if (vals[0]?.includes("Amount Chargeable (in words)")) {
          amountInWordsText = vals[1] ?? "";
        }
      });

      assert.ok(negativeRouterFound, `Router buyback row missing (gstEnabled=${gstEnabled})`);
      assert.ok(negativeSwitchFound, `Switch buyback row missing (gstEnabled=${gstEnabled})`);
      assert.equal(grandTotalCount, 1, `Gross total should appear exactly once (gstEnabled=${gstEnabled})`);
      assert.ok(buybackCreditFound, `Buyback Credit row missing (gstEnabled=${gstEnabled})`);
      assert.ok(netPayableFound, `Net Customer Payable row missing (gstEnabled=${gstEnabled})`);
      assert.ok(
        amountInWordsText.includes("Ten Thousand"),
        `Amount in Words should reflect payableAmount (10000), got: ${amountInWordsText}`,
      );
    }
  });

  it("omits buyback summary rows when no buybacks exist", async () => {
    const settings = buildSettings();
    const quotation = buildPreviewQuotation(settings);
    const ctx = buildExportContext(quotation, settings);
    const buf = await generateQuotationExcel(ctx);
    const wb = await parseWorkbook(buf);
    const ws = wb.getWorksheet("Quotation")!;

    let foundBuybackSummary = false;
    ws.eachRow((row) => {
      row.eachCell((cell) => {
        const val = cellText(cell.value);
        if (val.includes("Buyback Credit") || val.includes("Net Customer Payable")) {
          foundBuybackSummary = true;
        }
      });
    });

    assert.equal(foundBuybackSummary, false, "No-buyback Excel should not render buyback summary rows");
  });

  it("shows Customer Credit / Refund Due and aligns amount-in-words when buyback exceeds grandTotal", async () => {
    const settings = buildSettings({ gstEnabled: false });
    const quotation = buildPreviewQuotation(settings);
    const qAny = quotation as any;
    qAny.lineItems[0] = {
      ...qAny.lineItems[0],
      quantity: 1,
      unitPrice: 10023,
      lineTotal: 10023,
      gstRate: 0,
      taxAmount: 0,
    };
    qAny.subtotal = 10023;
    qAny.grandTotal = 10023;
    qAny.buybackTotal = 11000;
    qAny.payableAmount = 0;
    qAny.buybacks = [
      {
        productName: "High-value Exchange Unit",
        sku: "EX-999",
        quantity: 1,
        totalCost: 11000,
        remarks: "",
      },
    ];

    const ctx = buildExportContext(quotation, settings);
    ctx.gstEnabled = false;
    const buf = await generateQuotationExcel(ctx);
    const wb = await parseWorkbook(buf);
    const ws = wb.getWorksheet("Quotation")!;

    let foundNetPayableZero = false;
    let foundExcessDue = false;
    let amountInWordsLabel = "";
    let amountInWordsText = "";

    ws.eachRow((row) => {
      const vals: string[] = [];
      row.eachCell((cell) => vals.push(cellText(cell.value)));
      if (vals.some((v) => v === "Net Customer Payable") && vals.some((v) => Number(v) === 0)) {
        foundNetPayableZero = true;
      }
      if (
        vals.some((v) => v === "Customer Credit / Refund Due") &&
        vals.some((v) => Number(v) === 977)
      ) {
        foundExcessDue = true;
      }
      if (vals[0]?.includes("Customer Credit / Refund Due (in words):")) {
        amountInWordsLabel = vals[0];
        amountInWordsText = vals[1] ?? "";
      }
    });

    assert.ok(foundNetPayableZero, "Excel must show Net Customer Payable = 0");
    assert.ok(foundExcessDue, "Excel must show Customer Credit / Refund Due = 977");
    assert.ok(amountInWordsLabel, "Excel must label amount-in-words as Customer Credit / Refund Due");
    assert.ok(
      amountInWordsText.includes("Nine Hundred Seventy Seven"),
      `Excel amount-in-words should spell out 977, got: ${amountInWordsText}`,
    );
  });
});
