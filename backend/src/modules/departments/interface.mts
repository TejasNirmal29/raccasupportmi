// src/modules/departments/interface.mts

export interface IDepartment {
  id: string;
  name: string;
  code: string;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface PaginationMeta {
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface PaginatedDepartments {
  data: IDepartment[];
  meta: PaginationMeta;
}

export interface DepartmentFilters {
  page: number;
  limit: number;
  search?: string;
  isActive?: boolean;
}
