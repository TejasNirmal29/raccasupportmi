import type { WarrantyStatus, ActorType } from "@prisma/client.ts";

export interface IWarranty {
  id: string;
  warrantyNo: string;
  status: WarrantyStatus;
  customerId: string;
  customer: {
    id: string;
    customerId: string;
    companyName: string;
    homeBranchId?: string | null;
  };
  productCategoryId: string;
  productCategory: { id: string; name: string };
  productId: string | null;
  product?: { id: string; name: string; sku: string } | null;
  serialNumber: string;
  description: string | null;
  startDate: Date;
  periodYears: number;
  periodMonths: number;
  expiresAt: Date;
  invoiceUrl: string | null;
  createdByUserId: string | null;
  createdByTechId: string | null;
  createdByActorName: string;
  createdByActorType: ActorType;
  createdAt: Date;
  updatedAt: Date;
}

export interface WarrantyFilters {
  page: number;
  limit: number;
  search?: string;
  customerId?: string;
  productCategoryId?: string;
  status?: WarrantyStatus;
  fromDate?: Date;
  toDate?: Date;
  /** From resolveHomeBranchFilter — scopes via customer.homeBranchId. */
  homeBranchFilter?:
    | { homeBranchId: string }
    | { homeBranchId: { in: string[] } }
    | Record<string, never>;
}

export interface PaginatedWarranties {
  data: IWarranty[];
  meta: { total: number; page: number; limit: number; totalPages: number };
}

export interface CreateWarrantyData {
  warrantyNo: string;
  customerId: string;
  productCategoryId: string;
  serialNumber: string;
  description?: string;
  startDate: Date;
  periodYears: number;
  periodMonths: number;
  expiresAt: Date;
  invoiceUrl?: string;
  createdByUserId?: string;
  createdByTechId?: string;
  createdByActorName: string;
  createdByActorType: ActorType;
}

export interface UpdateWarrantyData {
  description?: string;
  startDate?: Date;
  periodYears?: number;
  periodMonths?: number;
  expiresAt?: Date;
  invoiceUrl?: string;
  status?: WarrantyStatus;
  productId?: string | null;
  productCategoryId?: string;
}

export interface WarrantyLookupResult {
  warrantyId: string;
  warrantyNo: string;
  status: WarrantyStatus;
  expiresAt: Date;
  serialNumber: string;
  productCategory: { id: string; name: string };
}
