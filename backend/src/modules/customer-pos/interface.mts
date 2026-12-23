// src/modules/customer-pos/interface.mts

import type {
  CustomerPoStatus,
  DeliveryChallanPodStatus,
  DeliveryChallanStatus,
} from "@prisma/client.ts";

export interface ICustomerPoLinkedDeliveryChallan {
  id: string;
  dcNo: string;
  challanDate: Date;
  status: DeliveryChallanStatus;
  dispatchDate: Date | null;
  courierCompany: string | null;
  courierOtherName: string | null;
  docketNumber: string | null;
  podStatus: DeliveryChallanPodStatus | null;
  podReceivedAt: Date | null;
}

export interface ICustomerPurchaseOrderLine {
  id: string;
  customerPoId: string;
  sortOrder: number;
  productId: string;
  description: string;
  sku: string | null;
  uom: string | null;
  hsnSac: string | null;
  orderedQty: number;
  dispatchedQty?: number;
  draftReservedQty?: number;
  remainingQty?: number;
  product?: {
    id: string;
    name: string;
    sku: string | null;
    hsnSac: string | null;
    unit: string | null;
    requireSerialNumbers: boolean;
    isActive: boolean;
    deletedAt: Date | null;
  };
}

export interface ICustomerPurchaseOrder {
  id: string;
  poNumber: string;
  customerId: string;
  branchId: string;
  quotationId: string | null;
  receivedDate: Date;
  status: CustomerPoStatus;
  filePath: string | null;
  fileName: string | null;
  notes: string | null;
  createdByUserId: string | null;
  createdByTechId: string | null;
  isDeleted: boolean;
  deletedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  customer?: {
    id: string;
    companyName: string;
    pocName?: string | null;
    pocPhone?: string | null;
    secondaryPocName?: string | null;
    secondaryPocPhone?: string | null;
    address?: string | null;
    city?: string | null;
    gstNumber?: string | null;
  };
  branch?: { id: string; name: string; code: string };
  quotation?: {
    id: string;
    quoteNo: string;
    grandTotal?: number;
  } | null;
  lines?: ICustomerPurchaseOrderLine[];
  deliveryChallans?: ICustomerPoLinkedDeliveryChallan[];
}

export interface PaginationMeta {
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface PaginatedCustomerPos {
  data: ICustomerPurchaseOrder[];
  meta: PaginationMeta;
}

export interface CustomerPoFilters {
  page: number;
  limit: number;
  search?: string;
  status?: CustomerPoStatus;
  customerId?: string;
  branchId?: string | { in: string[] };
}

export interface ICustomerPoDeliveryChallanPrefillLine {
  customerPoLineId: string;
  productId: string | null;
  productName: string;
  sku: string | null;
  description: string;
  hsnSac: string | null;
  uom: string | null;
  orderedQty: number;
  dispatchedQty: number;
  draftReservedQty: number;
  remainingQty: number;
  quantity: number;
  requireSerialNumbers: boolean;
}

export interface ICustomerPoDeliveryChallanPrefill {
  poId: string;
  poNumber: string;
  receivedDate: Date;
  branchId: string;
  customerId: string;
  companyName: string;
  address: string | null;
  city: string | null;
  pocName: string | null;
  pocPhone: string | null;
  gstNumber: string | null;
  quotationId: string | null;
  quoteNo: string | null;
  hasLinkedProducts: boolean;
  lines: ICustomerPoDeliveryChallanPrefillLine[];
}
