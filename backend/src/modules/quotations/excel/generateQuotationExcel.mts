import ExcelJS from "exceljs";
import type { QuotationExportContext } from "../interface.mts";
import { prepareExcelContext } from "./exportContext.mts";
import { quotationExcelTitle, renderQuotationWorkbook } from "./renderWorkbook.mts";

export { quotationExcelTitle };

/**
 * Quotation Excel export — native spreadsheet (Calibri, gridlines, Excel Table).
 * PDF layout is available via the separate PDF export.
 */
export async function generateQuotationExcel(
  context: QuotationExportContext,
): Promise<Buffer> {
  const prepared = await prepareExcelContext(context);
  const wb = new ExcelJS.Workbook();
  wb.creator = context.organization.name;
  wb.title = quotationExcelTitle(context);

  await renderQuotationWorkbook(wb, prepared);

  const ab = await wb.xlsx.writeBuffer();
  return Buffer.from(ab);
}
