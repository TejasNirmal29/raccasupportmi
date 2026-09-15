import type { QuotationExportContext } from "./letter-common.mts";
import { generateQuotationExcel as generateExcelWorkbook } from "./excel/generateQuotationExcel.mts";
import { toPdfContext } from "./quotation-letter-common.mts";

export function generateQuotationExcel(
  ctx: QuotationExportContext,
): Promise<Buffer> {
  return generateExcelWorkbook(toPdfContext(ctx));
}
