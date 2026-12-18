import type { QuotationStatus } from "@prisma/client.ts";



export interface QuotationLineItemRow {

  id: string;

  sortOrder: number;

  lineType: string;

  description: string;

  sku: string | null;

  uom: string | null;

  hsnSac: string | null;

  quantity: number;

  unitPrice: number;

  purchasePrice: number | null;

  discountPercent: number;

  taxableAmount: number;

  gstRate: number;

  cgst: number;

  sgst: number;

  igst: number;

  lineTotal: number;

  warrantyMonths: number | null;

  warrantyNotes: string | null;

  internalNote: string | null;

  productId: string | null;

}



export interface QuotationStatusHistoryRow {

  id: string;

  fromStatus: QuotationStatus | null;

  toStatus: QuotationStatus;

  changedByUserId: string | null;

  changedByName: string | null;

  note: string | null;

  createdAt: Date;

}



export interface QuotationCommentRow {

  id: string;

  quotationId: string;

  userId: string | null;

  authorName: string | null;

  body: string;

  createdAt: Date;

}



export interface QuotationAttachmentRow {

  id: string;

  quotationId: string;

  fileName: string;

  filePath: string;

  mimeType: string | null;

  fileSize: number | null;

  uploadedByUserId: string | null;

  createdAt: Date;

}



export interface IQuotation {

  id: string;

  quoteNo: string;

  customerId: string;

  branchId: string;

  branch?: {
    id: string;
    name: string;
    code: string | null;
    address: string | null;
    city: string | null;
    state: string | null;
    pincode: string | null;
    gstin?: string | null;
  } | null;

  customer: {

    id: string;

    customerId: string;

    companyName: string;

    pocName: string;

    pocPhone: string;

    pocEmail?: string | null;

    city?: string | null;

    address?: string | null;

    gstNumber: string | null;

  };

  status: QuotationStatus;

  issueDate: Date;

  validUntil: Date;

  subtotal: number;

  discountTotal: number;

  cgstAmount: number;

  sgstAmount: number;

  igstAmount: number;

  taxTotal: number;

  grandTotal: number;

  placeOfSupply: string | null;

  isInterState: boolean;

  gstEnabled: boolean;

  showSkuHsn: boolean;

  showUom: boolean;

  showDiscount: boolean;

  pricingMode: "PER_LINE" | "TOTAL";

  combinedProductTotal: number | null;

  companyGstState: string | null;

  companyGstin: string | null;

  billingCompanyName: string | null;

  billingContactName: string | null;

  billingPhone: string | null;

  billingAddress: string | null;

  billingCity: string | null;

  billingState: string | null;

  billingPincode: string | null;

  billingGstNumber: string | null;

  shippingSameAsBilling: boolean;

  shippingCompanyName: string | null;

  shippingContactName: string | null;

  shippingPhone: string | null;

  shippingAddress: string | null;

  shippingCity: string | null;

  shippingState: string | null;

  shippingPincode: string | null;

  shippingGstNumber: string | null;

  terms: string | null;

  termsCategory: string | null;

  notes: string | null;

  fromName: string | null;

  fromTitle: string | null;

  fromPhone: string | null;

  fromEmail: string | null;

  referenceNo: string | null;

  currency: string | null;

  salespersonUserId: string | null;

  approvedAt: Date | null;

  approvedByUserId: string | null;

  sentAt: Date | null;

  emailSentTo: string | null;

  completedAt: Date | null;

  nextFollowUpAt: Date | null;

  closeReason: string | null;

  closeReasonNote: string | null;

  closedAt: Date | null;

  createdByUserId: string | null;

  createdByTechId?: string | null;

  createdByActorName: string | null;

  lineItems: QuotationLineItemRow[];

  statusHistory?: QuotationStatusHistoryRow[];

  comments?: QuotationCommentRow[];

  attachments?: QuotationAttachmentRow[];

  purchaseEnquiry?: {
    id: string;
    enqNo: string;
    status: string;
  } | null;

  createdAt: Date;

  updatedAt: Date;

}



export interface QuotationFilters {
  page: number;
  limit: number;
  search?: string;
  status?: QuotationStatus;
  customerId?: string;
  createdByUserId?: string;
  createdByTechId?: string;
  dateFrom?: Date;
  dateTo?: Date;
  branchId?: string | { in: string[] };
}



export interface PaginatedQuotations {

  data: IQuotation[];

  total: number;

  page: number;

  limit: number;

  totalPages: number;

}

/** Line item shape used by PDF/Excel export builders (CRMMI-compatible alias). */
export type QuotationLineItemDto = QuotationLineItemRow;

/** Organization block for CRMMI-style PDF export. */
export interface QuotationPdfOrganization {
  name: string;
  logoUrl: string | null;
  gstState: string | null;
  settings: Record<string, unknown>;
}

export interface QuotationPdfContext {
  quotation: IQuotation;
  organization: QuotationPdfOrganization;
  excelColumns?: {
    showPurchasePrice: boolean;
    showPurchaseTotalAmount?: boolean;
    showInternalNote: boolean;
    lineItemColumns?: string[];
  };
}

/** CRMMI-compatible alias used by the Excel/PDF export modules. */
export type QuotationExportContext = QuotationPdfContext;

