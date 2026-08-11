import type { Prisma } from "@prisma/client.ts";

export interface ITechnicianBranch {
  id: string;
  name: string;
  code: string | null;
  isPrimary: boolean;
}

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
  exitDate?: Date | null;
  createdAt: Date;
  updatedAt: Date;
  quotationCanCreate: boolean;
  quotationCanEdit: boolean;
  quotationCanExport: boolean;
  orgRoleId?: string | null;
  canViewAllBranches?: boolean;
  orgRole?: {
    id: string;
    name: string;
    code: string;
    audience: string;
  } | null;
  branches?: ITechnicianBranch[];
}

export interface TechnicianFilters {
  page: number;
  limit: number;
  search?: string;
  city?: string;
  isActive?: boolean;
  /** true = exitDate set (retired); false = exitDate null (inactive without exit) */
  hasExitDate?: boolean;
  orgRoleId?: string;
  /** From resolveBranchFilter — scopes via TechnicianBranch membership. */
  branchId?: string | { in: string[] };
}

export interface PaginatedTechnicians {
  data: ITechnician[];
  meta: { total: number; page: number; limit: number; totalPages: number };
}
