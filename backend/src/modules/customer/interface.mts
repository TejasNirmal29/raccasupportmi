// src/modules/customer/interface.mts

export interface ICustomer {
  id: string;
  customerId: string;
  companyName: string;
  pocName: string;
  pocPhone: string;
  pocEmail: string;
  city: string;
  address: string | null;
  gstNumber: string | null;
  gstImageUrl: string | null;
  isActive: boolean;
  categoryId: string;
  category: { id: string; name: string; prefix: string };
  totalTickets: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface CustomerOption {
  id: string;
  customerId: string;
  companyName: string;
  pocName: string;
  pocPhone: string;
  city: string;
  category: { id: string; name: string };
}

export interface ICustomerRepository {
  findAll(filters: CustomerFilters): Promise<PaginatedCustomers>;
  findOptions(): Promise<CustomerOption[]>;
  findById(id: string): Promise<ICustomer | null>;
  create(data: CreateCustomerData): Promise<ICustomer>;
  update(id: string, data: UpdateCustomerData): Promise<ICustomer>;
  softDelete(id: string): Promise<void>;
}

export interface CreateCustomerData {
  companyName: string;
  pocName: string;
  pocPhone: string;
  pocEmail: string;
  city: string;
  address?: string;
  gstNumber?: string;
  gstImageUrl?: string;
  categoryId: string;
  customerId: string;
}

export interface UpdateCustomerData {
  companyName?: string;
  pocName?: string;
  pocPhone?: string;
  pocEmail?: string;
  city?: string;
  address?: string;
  gstNumber?: string;
  gstImageUrl?: string;
  isActive?: boolean;
  categoryId?: string;
}

export interface CustomerFilters {
  page: number;
  limit: number;
  search?: string;
  city?: string;
  categoryId?: string;
  isActive?: boolean;
}

export interface PaginatedCustomers {
  data: ICustomer[];
  meta: { total: number; page: number; limit: number; totalPages: number };
}

export interface ICustomerSearchResult {
  id:          string;
  customerId:  string;
  companyName: string;
  pocName:     string;
  pocPhone:    string;
  pocEmail:    string;
  city:        string;
}

