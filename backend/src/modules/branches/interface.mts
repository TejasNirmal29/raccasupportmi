// src/modules/branches/interface.mts

export interface IBranch {
  id: string;
  name: string;
  code: string;
  city: string | null;
  state: string | null;
  pincode: string | null;
  gstin: string | null;
  address: string | null;
  phone: string | null;
  isActive: boolean;
  isDefault: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface PaginationMeta {
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface PaginatedBranches {
  data: IBranch[];
  meta: PaginationMeta;
}

export interface BranchFilters {
  page: number;
  limit: number;
  search?: string;
  isActive?: boolean;
}

export interface BranchMembership {
  branchId: string;
  branch: { id: string; name: string; code: string; isActive: boolean };
  isPrimary: boolean;
}

export interface UserBranchMemberships {
  user: { id: string; name: string; email: string; role: string };
  branches: BranchMembership[];
  primaryBranchId: string | null;
}

export interface TechnicianBranchMemberships {
  technician: {
    id: string;
    techId: string;
    fullName: string;
    email: string;
  };
  branches: BranchMembership[];
  primaryBranchId: string | null;
}

export interface MeBranchesResult {
  branches: IBranch[];
  primaryBranchId: string | null;
  defaultBranchId: string | null;
  canViewAll: boolean;
  /** Concrete memberships — not expanded when canViewAll is true. */
  membershipBranchIds: string[];
}
