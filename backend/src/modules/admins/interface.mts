import type { Role, SuperAdminLevel } from "@prisma/client.ts";

export interface IAdmin {
  id: string;
  name: string;
  email: string;
  phone: string;
  role: Role;
  superAdminLevel: SuperAdminLevel | null;
  isSystemAdmin: boolean;
  designation: string | null;
  quotationCanCreate: boolean;
  quotationCanEdit: boolean;
  quotationCanApprove: boolean;
  quotationCanExport: boolean;
  quotationCanDelete: boolean;
  quotationViewOnly: boolean;
  dob: Date | null;
  isActive: boolean;
  canViewAllBranches?: boolean;
  departmentId?: string | null;
  department?: { id: string; name: string; code: string } | null;
  orgRoleId?: string | null;
  orgRole?: { id: string; name: string; code: string } | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface AdminFilters {
  page: number;
  limit: number;
  search?: string;
  isActive?: boolean;
}

export interface PaginatedAdmins {
  data: IAdmin[];
  meta: { total: number; page: number; limit: number; totalPages: number };
}
