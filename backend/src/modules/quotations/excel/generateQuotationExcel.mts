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
  const title = quotationExcelTitle(context);
  const wb = new ExcelJS.Workbook();
  wb.creator = context.organization.name;
  wb.company = context.organization.name;
  wb.title = title;
  wb.description = `${title} — quotation exported from Racca SupportMi (Racca CRM).`;

  await renderQuotationWorkbook(wb, prepared);

  const ab = await wb.xlsx.writeBuffer();
  return Buffer.from(ab);
}
