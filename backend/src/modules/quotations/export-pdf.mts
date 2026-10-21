import type { QuotationExportContext } from "./letter-common.mts";
import { generateQuotationPdf as generateCrmMiStylePdf } from "./pdf/generateQuotationPDF.mts";
import { toPdfContext } from "./quotation-letter-common.mts";
import type { QuotationPdfDocumentType } from "./pdf/document-type.mts";

export function generateQuotationPdf(
  ctx: QuotationExportContext,
  documentType: QuotationPdfDocumentType = "PROFORMA_INVOICE",
): Promise<Buffer> {
  const context = toPdfContext(ctx);
  return generateCrmMiStylePdf(context, documentType);
}
