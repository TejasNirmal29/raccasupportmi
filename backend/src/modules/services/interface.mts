// src/modules/product-category/interface.mts

export interface IProductCategory {
  id:        string;
  name:      string;
  isActive:  boolean;
  isDefault: boolean;
  sortOrder: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface IProductCategoryOption {
  id:   string;
  name: string;
}

export interface IProductCategoryRepository {
  findAll(filters: ProductCategoryFilters): Promise<PaginatedProductCategories>;
  findAllOptions(): Promise<IProductCategoryOption[]>;
  findById(id: string): Promise<IProductCategory | null>;
  findByName(name: string): Promise<IProductCategory | null>;
  create(data: CreateProductCategoryData): Promise<IProductCategory>;
  update(id: string, data: UpdateProductCategoryData): Promise<IProductCategory>;
  delete(id: string): Promise<void>;
}

export interface CreateProductCategoryData {
  name:      string;
  sortOrder: number;
}

export interface UpdateProductCategoryData {
  name?:      string;
  isActive?:  boolean;
  sortOrder?: number;
}

export interface ProductCategoryFilters {
  page:      number;
  limit:     number;
  isActive?: boolean;
  search?:   string;
}

export interface PaginatedProductCategories {
  data: IProductCategory[];
  meta: { total: number; page: number; limit: number; totalPages: number };
}
