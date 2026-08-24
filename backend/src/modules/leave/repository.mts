// src/modules/leave/repository.mts

import { prisma } from "@/lib/prisma.mts";
import type { Prisma } from "@prisma/client.ts";
import type {
  ILeaveRequest,
  LeaveFilters,
  PaginatedLeaveRequests,
} from "./interface.mts";

export const leaveInclude = {
  user: { select: { id: true, name: true } },
  technician: { select: { id: true, fullName: true, techId: true } },
  branch: { select: { id: true, name: true, code: true } },
  approvedByUser: { select: { id: true, name: true } },
} satisfies Prisma.LeaveRequestInclude;

type Row = Prisma.LeaveRequestGetPayload<{ include: typeof leaveInclude }>;

export function mapLeaveRequest(row: Row): ILeaveRequest {
  return {
    id: row.id,
    userId: row.userId,
    technicianId: row.technicianId,
    branchId: row.branchId,
    leaveType: row.leaveType,
    status: row.status,
    startDate: row.startDate,
    endDate: row.endDate,
    days: Number(row.days),
    reason: row.reason,
    reviewNotes: row.reviewNotes,
    approvedByUserId: row.approvedByUserId,
    reviewedAt: row.reviewedAt,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    user: row.user,
    technician: row.technician,
    branch: row.branch,
    approvedByUser: row.approvedByUser,
  };
}

function paginate(page = 1, limit = 25) {
  const safePage = Math.max(1, page);
  const safeLimit = Math.max(1, limit);
  return {
    skip: (safePage - 1) * safeLimit,
    take: safeLimit,
    page: safePage,
    limit: safeLimit,
  };
}

function utcMidnightFromYmd(ymd: string): Date {
  return new Date(`${ymd}T00:00:00.000Z`);
}

function searchOr(search: string): Prisma.LeaveRequestWhereInput["OR"] {
  const term = search.trim();
  return [
    { user: { name: { contains: term, mode: "insensitive" } } },
    {
      technician: {
        OR: [
          { fullName: { contains: term, mode: "insensitive" } },
          { techId: { contains: term, mode: "insensitive" } },
        ],
      },
    },
  ];
}

function dateRangeWhere(
  dateFrom?: string,
  dateTo?: string,
): Prisma.LeaveRequestWhereInput | undefined {
  if (!dateFrom && !dateTo) return undefined;
  const clause: Prisma.LeaveRequestWhereInput = {};
  if (dateTo) {
    clause.startDate = { lte: utcMidnightFromYmd(dateTo) };
  }
  if (dateFrom) {
    clause.endDate = { gte: utcMidnightFromYmd(dateFrom) };
  }
  return clause;
}

class LeaveRepository {
  async findAll(filters: LeaveFilters): Promise<PaginatedLeaveRequests> {
    const { skip, take, page, limit } = paginate(filters.page, filters.limit);

    const where: Prisma.LeaveRequestWhereInput = {
      ...(filters.status && { status: filters.status }),
      ...(filters.leaveType && { leaveType: filters.leaveType }),
      ...(filters.userId && { userId: filters.userId }),
      ...(filters.technicianId && { technicianId: filters.technicianId }),
      ...(filters.branchId && {
        branchId:
          typeof filters.branchId === "string"
            ? filters.branchId
            : { in: filters.branchId.in },
      }),
      ...(filters.search?.trim() && { OR: searchOr(filters.search) }),
      ...dateRangeWhere(filters.dateFrom, filters.dateTo),
    };

    const [rows, total] = await Promise.all([
      prisma.leaveRequest.findMany({
        where,
        skip,
        take,
        orderBy: { startDate: "desc" },
        include: leaveInclude,
      }),
      prisma.leaveRequest.count({ where }),
    ]);

    return {
      data: rows.map(mapLeaveRequest),
      meta: {
        total,
        page,
        limit,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    };
  }

  async findById(id: string): Promise<ILeaveRequest | null> {
    const row = await prisma.leaveRequest.findUnique({
      where: { id },
      include: leaveInclude,
    });
    return row ? mapLeaveRequest(row) : null;
  }
}

export default new LeaveRepository();
