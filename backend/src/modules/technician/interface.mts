import type { Prisma } from "@prisma/client.ts";

export interface ITechnician {
  id: string;
  techId: string;
  fullName: string;
  dob: Date | null;
  phone: string;
  email: string;
  city: string;
  panNumber: string | null;
  address: string | null;
  isActive: boolean;
  joinDate: Date;
  createdAt: Date;
  updatedAt: Date;
  quotationCanCreate: boolean;
  quotationCanEdit: boolean;
  quotationCanExport: boolean;
}

export interface TechnicianFilters {
  page: number;
  limit: number;
  search?: string;
  city?: string;
  isActive?: boolean;
}

export interface PaginatedTechnicians {
  data: ITechnician[];
  meta: { total: number; page: number; limit: number; totalPages: number };
}
