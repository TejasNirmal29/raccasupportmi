import { prisma } from "@/lib/prisma.mts";
import { AppError } from "@/middlewares/error.middleware.mts";
import type { JWTPayload } from "@/lib/jwt.mts";
import {
  assertUserCanAccessBranch,
  resolveBranchFilter,
} from "@/lib/branch-scope.mts";
import type {
  AttendanceListQueryDtoType,
  UpdateAttendanceDtoType,
} from "./attendance.dto.mts";
import type { Prisma } from "@prisma/client.ts";

function mapAttendanceRow(row: {
  id: string;
  date: Date;
  clockIn: Date;
  clockOut: Date | null;
  isOpen: boolean;
  branchId: string;
  branch: { id: string; name: string; code: string } | null;
  technician: {
    id: string;
    techId: string;
    fullName: string;
    city: string | null;
  };
}) {
  const hoursWorked =
    row.clockOut != null
      ? Math.round(
          ((row.clockOut.getTime() - row.clockIn.getTime()) / 3_600_000) * 100,
        ) / 100
      : null;
  return {
    id: row.id,
    date: row.date,
    clockIn: row.clockIn,
    clockOut: row.clockOut,
    isOpen: row.isOpen,
    hoursWorked,
    branchId: row.branchId,
    branch: row.branch,
    technician: row.technician,
  };
}

const attendanceInclude = {
  technician: {
    select: {
      id: true,
      techId: true,
      fullName: true,
      city: true,
    },
  },
  branch: { select: { id: true, name: true, code: true } },
} satisfies Prisma.ClockLogInclude;

function dayStart(ymd: string): Date {
  return new Date(`${ymd}T00:00:00.000Z`);
}

function dayEnd(ymd: string): Date {
  return new Date(`${ymd}T23:59:59.999Z`);
}

class AttendanceReportService {
  async list(query: AttendanceListQueryDtoType, actor: JWTPayload) {
    const branchFilter = await resolveBranchFilter(actor, query.branchId);
    const page = query.page;
    const limit = query.limit;
    const skip = (page - 1) * limit;

    const where: Prisma.ClockLogWhereInput = {
      ...("branchId" in branchFilter ? { branchId: branchFilter.branchId } : {}),
      ...(query.technicianId ? { technicianId: query.technicianId } : {}),
      ...(query.status === "open"
        ? { isOpen: true }
        : query.status === "closed"
          ? { isOpen: false }
          : {}),
      ...(query.dateFrom || query.dateTo
        ? {
            date: {
              ...(query.dateFrom ? { gte: dayStart(query.dateFrom) } : {}),
              ...(query.dateTo ? { lte: dayEnd(query.dateTo) } : {}),
            },
          }
        : {}),
      ...(query.search?.trim()
        ? {
            technician: {
              OR: [
                {
                  fullName: {
                    contains: query.search.trim(),
                    mode: "insensitive",
                  },
                },
                {
                  techId: {
                    contains: query.search.trim(),
                    mode: "insensitive",
                  },
                },
              ],
            },
          }
        : {}),
    };

    const [rows, total] = await prisma.$transaction([
      prisma.clockLog.findMany({
        where,
        include: attendanceInclude,
        orderBy: [{ date: "desc" }, { clockIn: "desc" }],
        skip,
        take: limit,
      }),
      prisma.clockLog.count({ where }),
    ]);

    return {
      data: rows.map(mapAttendanceRow),
      meta: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit) || 1,
      },
    };
  }

  async update(
    id: string,
    dto: UpdateAttendanceDtoType,
    actor: JWTPayload,
  ) {
    const existing = await prisma.clockLog.findUnique({
      where: { id },
      select: {
        id: true,
        branchId: true,
        date: true,
        technicianId: true,
        clockIn: true,
        clockOut: true,
        isOpen: true,
      },
    });
    if (!existing) throw new AppError("Attendance record not found", 404);

    await assertUserCanAccessBranch(actor, existing.branchId);

    const clockIn = new Date(dto.clockIn);
    const clearOut =
      dto.clockOut === null ||
      dto.clockOut === undefined ||
      dto.clockOut === "";
    const clockOut = clearOut ? null : new Date(dto.clockOut as string);

    if (Number.isNaN(clockIn.getTime())) {
      throw new AppError("Invalid clock-in time", 400);
    }
    if (clockOut && Number.isNaN(clockOut.getTime())) {
      throw new AppError("Invalid clock-out time", 400);
    }
    if (clockOut && clockOut.getTime() < clockIn.getTime()) {
      throw new AppError("Clock-out must be after clock-in", 400);
    }

    const updated = await prisma.clockLog.update({
      where: { id },
      data: {
        clockIn,
        clockOut,
        isOpen: clockOut == null,
      },
      include: attendanceInclude,
    });

    return mapAttendanceRow(updated);
  }
}

export default new AttendanceReportService();
