import type ExcelJS from "exceljs";
import { quotationPdfFilename } from "@/lib/export-filename.mts";
import type { QuotationExportContext } from "../interface.mts";
import type { ExcelPreparedContext } from "./exportContext.mts";
import { renderExcelSheet } from "./sheets/excelSheet.mts";

export function quotationExcelTitle(context: QuotationExportContext): string {
  return quotationPdfFilename(
    context.quotation.customer.companyName,
    context.quotation.issueDate,
  ).replace(/\.pdf$/i, "");
}

/** Single native Excel sheet — tables, filters, number formats, gridlines. */
export async function renderQuotationWorkbook(
  wb: ExcelJS.Workbook,
  prepared: ExcelPreparedContext,
): Promise<void> {
  renderExcelSheet(wb, prepared);
}
