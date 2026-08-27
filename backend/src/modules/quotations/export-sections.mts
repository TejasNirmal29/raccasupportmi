/** Shared section labels for PDF and Excel quotation exports. */
export const QUOTATION_EXPORT_SECTIONS = {
  subjectLabel: "Subject:",
  terms: "Terms & Conditions",
  amountInWords: "Amount Chargeable (in words):",
  billingAddress: "Billing Address",
  shippingAddress: "Shipping Address",
  bankDetails: "Bank Details",
  companyPan: "Company PAN",
  seller: "Seller",
  lineItems: "Line items",
} as const;

const STATUS_LABELS: Record<string, string> = {
  DRAFT: "Draft",
  SENT: "Completed",
  ACCEPTED: "Approved",
  REJECTED: "Rejected",
  EXPIRED: "Expired",
  CONVERTED: "Converted",
};

/** Human-readable status for PDF / Excel meta (matches UI wording). */
export function formatQuotationStatusLabel(status: string): string {
  return STATUS_LABELS[status] ?? status;
}
