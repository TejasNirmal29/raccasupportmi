// src/modules/customer/interface.mts

export interface ICustomer {
  id: string;
  customerId: string;
  companyName: string;
  pocName: string;
  pocPhone: string | null;
  secondaryPocName?: string | null;
  secondaryPocPhone?: string | null;
  pocEmail: string;
  secondaryPocEmail?: string | null;
  city: string;
  address: string | null;
  gmapLink: string | null;
  gstNumber: string | null;
  gstImageUrl: string | null;
  isActive: boolean;
  portalEnabled: boolean;
  publicSlug: string | null;
  categoryId: string;
  category: { id: string; name: string };
  customerTypeId: string;
  customerType: { id: string; name: string; allowsProductCategory: boolean };
  productCategories: Array<{ id: string; name: string }>;
  homeBranchId: string | null;
  totalTickets: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface CustomerOption {
  id: string;
  customerId: string;
  companyName: string;
  pocName: string;
  pocPhone: string | null;
  city: string;
  category: { id: string; name: string };
  customerType: { id: string; name: string };
  productCategories: Array<{ id: string; name: string }>;
}

export interface ICustomerRepository {
  findAll(filters: CustomerFilters): Promise<PaginatedCustomers>;
  findOptions(): Promise<CustomerOption[]>;
  findById(id: string): Promise<ICustomer | null>;
  create(data: CreateCustomerData): Promise<ICustomer>;
  update(id: string, data: UpdateCustomerData): Promise<ICustomer>;
  hardDelete(id: string): Promise<void>;
  findByPublicSlug(slug: string): Promise<PublicCustomerStatusRow | null>;
  rotatePublicSlug(id: string, slug: string): Promise<void>;
  searchCustomers(q: string, limit: number): Promise<ICustomerSearchResult[]>;
  searchCustomersLite(
    q: string,
    limit: number,
  ): Promise<{ id: string; companyName: string }[]>;
}

export interface CreateCustomerData {
  customerId: string;
  companyName: string;
  pocName: string;
  pocPhone: string | null;
  secondaryPocName?: string | null;
  secondaryPocPhone?: string | null;
  pocEmail: string;
  secondaryPocEmail?: string | null;
  city: string;
  address?: string;
  gmapLink?: string;
  gstNumber?: string | null;
  gstImageUrl?: string;
  categoryId: string;
  customerTypeId: string;
  // Only populated when customerType.allowsProductCategory = true
  productCategoryIds?: string[];
  homeBranchId?: string | null;
  isActive?: boolean;
  publicSlug?: string;
}

export interface UpdateCustomerData {
  companyName?: string;
  pocName?: string;
  pocPhone?: string | null;
  secondaryPocName?: string | null;
  secondaryPocPhone?: string | null;
  pocEmail?: string;
  secondaryPocEmail?: string | null;
  city?: string;
  address?: string;
  gmapLink?: string;
  gstNumber?: string | null;
  gstImageUrl?: string;
  isActive?: boolean;
  portalEnabled?: boolean;
  categoryId?: string;
  customerTypeId?: string;
  // When provided, replaces the full set of linked product categories (set semantics)
  // Pass [] to clear all. Only valid when customerType.allowsProductCategory = true.
  productCategoryIds?: string[];
  homeBranchId?: string | null;
}

export interface CustomerFilters {
  page: number;
  limit: number;
  search?: string;
  city?: string;
  categoryId?: string;
  customerTypeId?: string;
  isActive?: boolean;
  // ADD:
  pocPhone?: string;
  pocEmail?: string;
  gstNumber?: string;
}

export interface PaginatedCustomers {
  data: ICustomer[];
  meta: { total: number; page: number; limit: number; totalPages: number };
}

export interface ICustomerSearchResult {
  id: string;
  customerId: string;
  companyName: string;
  pocName: string;
  pocPhone: string | null;
  secondaryPocName?: string | null;
  secondaryPocPhone?: string | null;
  pocEmail: string;
  secondaryPocEmail?: string | null;
  city: string;
  address: string | null;
  gstNumber: string | null;
  category: { id: string; name: string };
  customerType: { id: string; name: string };
  productCategories: Array<{ id: string; name: string }>;
}

// ─── Public status-link types ───────────────────────────────────────────────
// Used by the public `/c/:slug` endpoint. Contacts/POC/GST data is omitted.

export interface PublicTicketStatusItem {
  ticketNo: string;
  status: string;
  productCategoryName: string | null;
  createdAt: Date;
  closedAt: Date | null;
}

/** Row returned by repository — Prisma result mapped to a flat, structurally-typed shape. */
export interface PublicCustomerStatusRow {
  id: string;
  companyName: string;
  portalEnabled: boolean;
  ticketsCount: number;
  productCategories: Array<{ id: string; name: string }>;
  tickets: PublicTicketStatusItem[];
}

/** Public payload returned to the frontend — no internal IDs or flags. */
export interface PublicCustomerStatus {
  companyName: string;
  ticketsCount: number;
  productCategories: Array<{ id: string; name: string }>;
  tickets: PublicTicketStatusItem[];
}
