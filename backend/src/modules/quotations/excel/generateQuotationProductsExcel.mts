import ExcelJS from "exceljs";
import type { QuotationExportContext } from "../letter-common.mts";
import { safeCellValue } from "./sheets/excelSheet.mts";
import { BRAND, XL } from "@/utils/exportTheme.mts";

const INR_FORMAT = "₹#,##0.##";
const QTY_FORMAT = "#,##0.###";
const PCT_FORMAT = "0.##";

function productName(item: QuotationExportContext["quotation"]["lineItems"][number]): string {
  const linkedProduct = (item as typeof item & { product?: { name?: string | null } }).product;
  if (linkedProduct?.name?.trim()) return linkedProduct.name.trim();
  return item.description?.split(/\r?\n/, 1)[0]?.trim() || "Product";
}

function productDescription(item: QuotationExportContext["quotation"]["lineItems"][number]): string {
  const lines = item.description?.split(/\r?\n/) ?? [];
  return lines.slice(1).join("\n").trim();
}

/** Compact, filterable product register for procurement or internal review. */
export async function generateQuotationProductsExcel(
  context: QuotationExportContext,
): Promise<Buffer> {
  const quotation = context.quotation;
  const workbook = new ExcelJS.Workbook();
  workbook.creator = context.letter.companyName;
  workbook.company = context.letter.companyName;
  workbook.title = `Products - ${quotation.quoteNo}`;
  workbook.description = `Product list for quotation ${quotation.quoteNo}.`;

  const sheet = workbook.addWorksheet("Products", {
    views: [{ state: "frozen", ySplit: 4 }],
  });
  const lastColumn = 12;
  sheet.mergeCells(1, 1, 1, lastColumn);
  sheet.getCell(1, 1).value = safeCellValue(
    `Product List - Quotation ${quotation.quoteNo}`,
  );
  sheet.getCell(1, 1).font = {
    bold: true,
    size: 16,
    name: "Calibri",
    color: { argb: BRAND.primary },
  };
  sheet.getCell(1, 1).alignment = { vertical: "middle" };
  sheet.getRow(1).height = 28;

  sheet.getCell(2, 1).value = safeCellValue(
    `Customer: ${quotation.customer?.companyName || quotation.billingCompanyName || "—"}`,
  );
  sheet.getCell(2, 1).font = { bold: true, size: 10, name: "Calibri" };
  sheet.getCell(2, 4).value = safeCellValue(`Quote No: ${quotation.quoteNo}`);
  sheet.getCell(2, 4).font = { size: 10, name: "Calibri" };
  sheet.getCell(2, 8).value = safeCellValue(
    `Issue Date: ${new Date(quotation.issueDate).toLocaleDateString("en-IN")}`,
  );
  sheet.getCell(2, 8).font = { size: 10, name: "Calibri" };
  sheet.mergeCells(2, 1, 2, 3);
  sheet.mergeCells(2, 4, 2, 7);
  sheet.mergeCells(2, 8, 2, lastColumn);

  const headers = [
    "Sl No",
    "Product",
    "Description",
    "SKU",
    "HSN/SAC",
    "Qty",
    "UOM",
    "Unit Price",
    "Discount %",
    "GST %",
    "Taxable Amount",
    "Total Amount",
  ];
  const headerRow = 4;
  headers.forEach((header, index) => {
    const cell = sheet.getCell(headerRow, index + 1);
    XL.applyHeader(cell);
    cell.value = safeCellValue(header);
  });
  sheet.getRow(headerRow).height = 24;

  const lineItems = quotation.lineItems ?? [];
  lineItems.forEach((item, index) => {
    const row = sheet.getRow(headerRow + index + 1);
    const values: Array<string | number> = [
      index + 1,
      productName(item),
      productDescription(item),
      item.sku || "",
      item.hsnSac || "",
      Number(item.quantity) || 0,
      item.uom || "",
      Number(item.unitPrice) || 0,
      Number(item.discountPercent) || 0,
      Number(item.gstRate) || 0,
      Number(item.taxableAmount) || 0,
      Number(item.lineTotal) || 0,
    ];
    values.forEach((value, column) => {
      const cell = row.getCell(column + 1);
      cell.value = typeof value === "string" ? safeCellValue(value) : value;
      XL.applyDataCell(cell, index % 2 === 1);
      cell.alignment = {
        ...cell.alignment,
        horizontal: [1, 5].includes(column) ? "center" : column >= 7 ? "right" : "left",
        wrapText: column === 1 || column === 2,
      };
    });
    row.getCell(6).numFmt = QTY_FORMAT;
    row.getCell(8).numFmt = INR_FORMAT;
    row.getCell(9).numFmt = PCT_FORMAT;
    row.getCell(10).numFmt = PCT_FORMAT;
    row.getCell(11).numFmt = INR_FORMAT;
    row.getCell(12).numFmt = INR_FORMAT;
    row.height = Math.max(20, productDescription(item).length > 70 ? 34 : 20);
  });

  if (lineItems.length > 0) {
    sheet.addTable({
      name: "QuotationProducts",
      ref: `A${headerRow}:L${headerRow + lineItems.length}`,
      headerRow: true,
      totalsRow: false,
      style: { theme: "TableStyleMedium2", showRowStripes: true },
      columns: headers.map((name) => ({ name })),
      rows: lineItems.map((_, index) =>
        headers.map((__, column) => sheet.getCell(headerRow + index + 1, column + 1).value),
      ),
    });
  } else {
    sheet.mergeCells(headerRow + 1, 1, headerRow + 1, lastColumn);
    sheet.getCell(headerRow + 1, 1).value = "No products on this quotation";
    sheet.getCell(headerRow + 1, 1).font = { italic: true, color: { argb: "FF64748B" } };
  }

  const widths = [8, 24, 38, 16, 14, 10, 10, 15, 13, 10, 17, 15];
  widths.forEach((width, index) => {
    sheet.getColumn(index + 1).width = width;
  });
  sheet.autoFilter = lineItems.length > 0
    ? { from: `A${headerRow}`, to: `L${headerRow + lineItems.length}` }
    : undefined;
  sheet.pageSetup = { orientation: "landscape", fitToPage: true, fitToWidth: 1, fitToHeight: 0 };
  const buffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(buffer);
}
