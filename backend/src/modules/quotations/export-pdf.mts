import type { QuotationExportContext } from "./letter-common.mts";
import { generateQuotationPdf as generateCrmMiStylePdf } from "./pdf/generateQuotationPDF.mts";
import { toPdfContext } from "./quotation-letter-common.mts";

export function generateQuotationPdf(
  ctx: QuotationExportContext,
): Promise<Buffer> {
  return generateCrmMiStylePdf(toPdfContext(ctx));
}
