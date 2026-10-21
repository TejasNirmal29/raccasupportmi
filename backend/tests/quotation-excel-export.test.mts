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
});
