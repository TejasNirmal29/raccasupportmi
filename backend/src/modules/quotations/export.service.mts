import type { QuotationExportContext } from "./letter-common.mts";
import { generateQuotationPdf } from "./export-pdf.mts";
import { generateQuotationExcel } from "./export-excel.mts";
import { generateQuotationProductsExcel } from "./excel/generateQuotationProductsExcel.mts";
import type { QuotationPdfDocumentType } from "./pdf/document-type.mts";

class QuotationExportService {
  exportToPdf(
    context: QuotationExportContext,
    documentType: QuotationPdfDocumentType = "PROFORMA_INVOICE",
  ): Promise<Buffer> {
    return generateQuotationPdf(context, documentType);
  }

  exportToExcel(context: QuotationExportContext): Promise<Buffer> {
    return generateQuotationExcel(context);
  }

  exportProductsToExcel(context: QuotationExportContext): Promise<Buffer> {
    return generateQuotationProductsExcel(context);
  }
}

export default new QuotationExportService();
