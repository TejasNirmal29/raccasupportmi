// src/modules/customer/interface.mts

export interface ICustomer {
  id: string;
  customerId: string;
  companyName: string;
  pocName: string;
  pocPhone: string | null;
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
  findOptions(
    homeBranchFilter?: CustomerFilters["homeBranchFilter"],
  ): Promise<CustomerOption[]>;
  findById(id: string): Promise<ICustomer | null>;
  create(data: CreateCustomerData): Promise<ICustomer>;
  update(id: string, data: UpdateCustomerData): Promise<ICustomer>;
  hardDelete(id: string): Promise<void>;
  searchCustomers(
    q: string,
    limit: number,
    homeBranchFilter?: CustomerFilters["homeBranchFilter"],
  ): Promise<ICustomerSearchResult[]>;
  searchCustomersLite(
    q: string,
    limit: number,
    homeBranchFilter?: CustomerFilters["homeBranchFilter"],
  ): Promise<{ id: string; companyName: string }[]>;
}

export interface CreateCustomerData {
  customerId: string;
  companyName: string;
  pocName: string;
  pocPhone: string | null;
  secondaryPocPhone?: string | null;
  pocEmail: string;
  secondaryPocEmail?: string | null;
  city: string;
  address?: string;
  gmapLink?: string;
  gstNumber?: string;
  gstImageUrl?: string;
  categoryId: string;
  customerTypeId: string;
  // Only populated when customerType.allowsProductCategory = true
  productCategoryIds?: string[];
  homeBranchId?: string | null;
  isActive?: boolean;
}

export interface UpdateCustomerData {
  companyName?: string;
  pocName?: string;
  pocPhone?: string | null;
  secondaryPocPhone?: string | null;
  pocEmail?: string;
  secondaryPocEmail?: string | null;
  city?: string;
  address?: string;
  gmapLink?: string;
  gstNumber?: string;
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
  homeBranchId?: string | null;
  /** When set (from resolveHomeBranchFilter), scopes list to home branch(es). */
  homeBranchFilter?:
    | { homeBranchId: string }
    | { homeBranchId: { in: string[] } }
    | Record<string, never>;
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
