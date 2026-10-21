export const QUOTATION_PDF_DOCUMENT_TYPES = [
  "PROFORMA_INVOICE",
  "QUOTATION",
] as const;

export type QuotationPdfDocumentType = (typeof QUOTATION_PDF_DOCUMENT_TYPES)[number];

export function quotationPdfDocumentTitle(type: QuotationPdfDocumentType): string {
  return type === "QUOTATION" ? "QUOTATION" : "PROFORMA INVOICE";
}

export function quotationPdfUsesCustomerAddress(type: QuotationPdfDocumentType): boolean {
  return type === "QUOTATION";
}

export function quotationPdfShowsAddressCards(type: QuotationPdfDocumentType): boolean {
  return type !== "QUOTATION";
}

export function quotationPdfShowsBankDetails(type: QuotationPdfDocumentType): boolean {
  return type !== "QUOTATION";
}
