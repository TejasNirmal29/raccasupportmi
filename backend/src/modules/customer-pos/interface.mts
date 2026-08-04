// src/modules/customer-pos/interface.mts

import type { CustomerPoStatus } from "@prisma/client.ts";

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
  isDeleted: boolean;
  deletedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  customer?: { id: string; companyName: string; pocName?: string | null };
  branch?: { id: string; name: string; code: string };
  quotation?: { id: string; quoteNo: string } | null;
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
