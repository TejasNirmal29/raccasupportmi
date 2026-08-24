// src/modules/leave/interface.mts

import type { LeaveStatus, LeaveType } from "@prisma/client.ts";

export interface ILeaveRequest {
  id: string;
  userId: string | null;
  technicianId: string | null;
  branchId: string | null;
  leaveType: LeaveType;
  status: LeaveStatus;
  startDate: Date;
  endDate: Date;
  days: number;
  reason: string | null;
  reviewNotes: string | null;
  approvedByUserId: string | null;
  reviewedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  user?: { id: string; name: string } | null;
  technician?: { id: string; fullName: string; techId: string } | null;
  branch?: { id: string; name: string; code: string } | null;
  approvedByUser?: { id: string; name: string } | null;
}

export interface PaginationMeta {
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface PaginatedLeaveRequests {
  data: ILeaveRequest[];
  meta: PaginationMeta;
}

export interface LeaveFilters {
  page: number;
  limit: number;
  status?: LeaveStatus;
  leaveType?: LeaveType;
  userId?: string;
  technicianId?: string;
  branchId?: string | { in: string[] };
  search?: string;
  dateFrom?: string;
  dateTo?: string;
}
