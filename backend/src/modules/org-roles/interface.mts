// src/modules/org-roles/interface.mts

import type { AppModule, OrgRoleAudience } from "@prisma/client.ts";

export interface IOrgRolePermission {
  id: string;
  module: AppModule;
  canView: boolean;
  canCreate: boolean;
  canEdit: boolean;
  canApprove: boolean;
  canDelete: boolean;
}

export interface IOrgRole {
  id: string;
  code: string;
  name: string;
  description: string | null;
  audience: OrgRoleAudience;
  isSystem: boolean;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
  permissions?: IOrgRolePermission[];
  /** Modules with at least one grant (list view). */
  grantedModuleCount?: number;
  /** Active users assigned to this role. */
  assignedUserCount?: number;
  /** Active technicians assigned to this role. */
  assignedTechnicianCount?: number;
}

export interface PaginationMeta {
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface PaginatedOrgRoles {
  data: IOrgRole[];
  meta: PaginationMeta;
}

export interface OrgRoleFilters {
  page: number;
  limit: number;
  search?: string;
  isActive?: boolean;
  audience?: OrgRoleAudience;
}
