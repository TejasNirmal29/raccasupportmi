// src/modules/purchase-orders/interface.mts

import type { PurchaseOrderLineType, PurchaseOrderStatus } from "@prisma/client.ts";

export interface IPurchaseOrderLineItem {
  id: string;
  sortOrder: number;
  lineType: PurchaseOrderLineType;
  description: string;
  sku: string | null;
  uom: string | null;
  hsnSac: string | null;
  quantity: number;
  unitPrice: number;
  discountPercent: number;
  taxableAmount: number;
  gstRate: number;
  cgst: number;
  sgst: number;
  igst: number;
  lineTotal: number;
  warrantyMonths: number | null;
  warrantyNotes: string | null;
  productId: string | null;
}

export interface IPurchaseOrder {
  id: string;
  poNo: string;
  branchId: string;
  vendorId: string;
  sourceQuotationId: string | null;
  status: PurchaseOrderStatus;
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
  showDiscount: boolean;
  sellerCompanyName: string | null;
  sellerAddress: string | null;
  sellerCity: string | null;
  sellerState: string | null;
  sellerPincode: string | null;
  sellerGstin: string | null;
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
  termsCategory: string | null;
  terms: string | null;
  notes: string | null;
  fromName: string | null;
  fromTitle: string | null;
  fromPhone: string | null;
  fromEmail: string | null;
  isDeleted: boolean;
  createdByUserId: string | null;
  createdByTechId: string | null;
  approvedByUserId: string | null;
  approvedAt: Date | null;
  receivedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  lineItems: IPurchaseOrderLineItem[];
  vendor?: {
    id: string;
    name: string;
    code: string | null;
    contactName?: string | null;
    phone?: string | null;
    secondaryPhone?: string | null;
    email?: string | null;
    secondaryEmail?: string | null;
    gstNumber?: string | null;
    address?: string | null;
    city?: string | null;
    state?: string | null;
    pincode?: string | null;
  } | null;
  branch?: {
    id: string;
    name: string;
    code: string;
    address?: string | null;
    city?: string | null;
    state?: string | null;
    pincode?: string | null;
    gstin?: string | null;
  } | null;
  sourceQuotation?: { id: string; quoteNo: string; status: string } | null;
}

export interface PaginationMeta {
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface PaginatedPurchaseOrders {
  data: IPurchaseOrder[];
  meta: PaginationMeta;
}

export interface PurchaseOrderFilters {
  page: number;
  limit: number;
  search?: string;
  status?: PurchaseOrderStatus;
  vendorId?: string;
  branchId?: string | { in: string[] };
}

// ─── Vendor ───────────────────────────────────────────────────────────────────

export interface IVendor {
  id: string;
  name: string;
  code: string | null;
  contactName: string | null;
  phone: string | null;
  secondaryPhone: string | null;
  email: string | null;
  secondaryEmail: string | null;
  gstNumber: string | null;
  address: string | null;
  city: string | null;
  state: string | null;
  pincode: string | null;
  services: string[];
  brands: string[];
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface PaginatedVendors {
  data: IVendor[];
  meta: PaginationMeta;
}

export interface VendorFilters {
  page: number;
  limit: number;
  search?: string;
  isActive?: boolean;
}
