import type { QuotationExportContext } from "./letter-common.mts";
import { generateQuotationPdf } from "./export-pdf.mts";
import { generateQuotationExcel } from "./export-excel.mts";

class QuotationExportService {
  exportToPdf(context: QuotationExportContext): Promise<Buffer> {
    return generateQuotationPdf(context);
  }

  exportToExcel(context: QuotationExportContext): Promise<Buffer> {
    return generateQuotationExcel(context);
  }
}

export default new QuotationExportService();
