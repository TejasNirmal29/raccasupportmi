// src/modules/catalog/interface.mts
// ─────────────────────────────────────────────────────────────────────────────
// Shared interfaces for: ProductCategory, CustomerCategory, CustomerType
// ─────────────────────────────────────────────────────────────────────────────

// ─── Generic pagination wrapper ───────────────────────────────────────────────
export interface PaginatedResult<T> {
  data: T[];
  meta: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  };
}

// ─── Generic option (dropdown) ────────────────────────────────────────────────
export interface IOption {
  id: string;
  name: string;
  isOther: boolean;
}

// ══════════════════════════════════════════════════════════════════════════════
// PRODUCT CATEGORY
// ════════════════════════════════════════════════════════════════════════════════

export interface IProductCategory {
  id: string;
  name: string;
  isDefault: boolean;
  isOther: boolean;
  sortOrder: number;
}

export interface IProductCategoryOption extends IOption {}

export interface CreateProductCategoryData {
  name: string;
  sortOrder: number;
}

export interface UpdateProductCategoryData {
  name?: string;
  sortOrder?: number;
}

export interface ProductCategoryFilters {
  page: number;
  limit: number;
  search?: string;
}

// ══════════════════════════════════════════════════════════════════════════════
// CUSTOMER CATEGORY
// ══════════════════════════════════════════════════════════════════════════════

export interface ICustomerCategory {
  id: string;
  name: string;
  isDefault: boolean;
}

export interface ICustomerCategoryOption {
  id: string;
  name: string;
}

export interface CreateCustomerCategoryData {
  name: string;
  isDefault: boolean;
}

export interface UpdateCustomerCategoryData {
  name?: string;

  isDefault?: boolean;
}

export interface CustomerCategoryFilters {
  page: number;
  limit: number;
  search?: string;
}

// ══════════════════════════════════════════════════════════════════════════════
// CUSTOMER TYPE  — append to catalog/interface.mts
// ══════════════════════════════════════════════════════════════════════════════

export interface ICustomerType {
  id: string;
  name: string;
  allowsProductCategory: boolean;
  isSystem: boolean;
  isActive: boolean;
}

export interface ICustomerTypeOption {
  id: string;
  name: string;
  allowsProductCategory: boolean;
  isDefault?: boolean; // only populated when isDefault flag exists on row
}

export interface CreateCustomerTypeData {
  name: string;
  allowsProductCategory: boolean;
}

export interface UpdateCustomerTypeData {
  name?: string;
  allowsProductCategory?: boolean;
  isActive?: boolean;
}

export interface CustomerTypeFilters {
  page: number;
  limit: number;
  search?: string;
  isActive?: boolean;
}
