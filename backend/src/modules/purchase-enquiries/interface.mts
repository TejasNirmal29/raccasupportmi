// src/modules/purchase-enquiries/interface.mts

import type { PurchaseEnquiryStatus } from "@prisma/client.ts";

export interface IPurchaseEnquiryLineItem {
  id: string;
  enquiryId: string;
  sortOrder: number;
  description: string;
  sku: string | null;
  hsnSac: string | null;
  uom: string | null;
  quantity: number;
  notes: string | null;
  productId: string | null;
  product?: { id: string; name: string; sku: string | null } | null;
}

export interface IPurchaseEnquiry {
  id: string;
  enqNo: string;
  branchId: string;
  vendorId: string | null;
  status: PurchaseEnquiryStatus;
  subject: string | null;
  notes: string | null;
  issueDate: Date;
  validUntil: Date | null;
  convertedPurchaseOrderId: string | null;
  sourceQuotationId: string | null;
  createdByUserId: string | null;
  createdByTechId: string | null;
  isDeleted: boolean;
  deletedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  lineItems: IPurchaseEnquiryLineItem[];
  branch?: { id: string; name: string; code: string };
  vendor?: { id: string; name: string; code: string | null } | null;
  convertedPurchaseOrder?: { id: string; poNo: string } | null;
}

export interface PaginationMeta {
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface PaginatedPurchaseEnquiries {
  data: IPurchaseEnquiry[];
  meta: PaginationMeta;
}

export interface PurchaseEnquiryFilters {
  page: number;
  limit: number;
  search?: string;
  status?: PurchaseEnquiryStatus;
  vendorId?: string;
  branchId?: string | { in: string[] };
}
