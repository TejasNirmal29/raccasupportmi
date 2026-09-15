import type { QuotationExportContext } from "./letter-common.mts";
import { generateQuotationPdf } from "./export-pdf.mts";
import { generateQuotationExcel } from "./export-excel.mts";
import { generateQuotationProductsExcel } from "./excel/generateQuotationProductsExcel.mts";

class QuotationExportService {
  exportToPdf(context: QuotationExportContext): Promise<Buffer> {
    return generateQuotationPdf(context);
  }

  exportToExcel(context: QuotationExportContext): Promise<Buffer> {
    return generateQuotationExcel(context);
  }

  exportProductsToExcel(context: QuotationExportContext): Promise<Buffer> {
    return generateQuotationProductsExcel(context);
  }
}

export default new QuotationExportService();
