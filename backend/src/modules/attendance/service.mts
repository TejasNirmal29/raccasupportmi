// src/modules/attendance/service.mts
import { prisma } from "@/lib/prisma.mts";
import { AppError } from "@/middlewares/error.middleware.mts";
import type { JWTPayload } from "@/lib/jwt.mts";
import {
  getActorPrimaryBranchId,
} from "@/lib/branch-scope.mts";
import {
  addCalendarDaysYmd,
  combineIstDateTime,
  istTodayUtcMidnight,
  istYmd,
  ymdFromDateOnly,
} from "@/utils/istDate.mts";
import { segmentHoursWorked } from "@/utils/attendanceHours.mts";
import type {
  ClockLocationDtoType,
  EveningClockOutDtoType,
  MorningClockInDtoType,
  MyAttendanceHistoryQueryDtoType,
  UpdateAttendanceSettingsDtoType,
  VisitClockInDtoType,
} from "./dto.mts";
import type { Prisma } from "@prisma/client.ts";
import { ActorType, AuditAction, LeaveStatus } from "@prisma/client.ts";

const segmentSelect = {
  id: true,
  date: true,
  kind: true,
  placeName: true,
  clockOutPlaceName: true,
  internalNote: true,
  sequence: true,
  clockIn: true,
  clockOut: true,
  isOpen: true,
  clockInLat: true,
  clockInLng: true,
  clockInAccuracy: true,
  clockOutLat: true,
  clockOutLng: true,
  clockOutAccuracy: true,
  branchId: true,
  branch: { select: { id: true, name: true, code: true } },
} satisfies Prisma.ClockLogSelect;

function mapSegment(
  row: Prisma.ClockLogGetPayload<{ select: typeof segmentSelect }>,
  asOf?: Date,
) {
  const hoursWorked = segmentHoursWorked(row.clockIn, row.clockOut, {
    isOpen: row.isOpen,
    asOf,
  });
  return {
    id: row.id,
    date:
      row.date instanceof Date
        ? row.date.toISOString().slice(0, 10)
        : String(row.date).slice(0, 10),
    kind: row.kind,
    placeName: row.placeName,
    clockOutPlaceName: row.clockOutPlaceName,
    internalNote: row.internalNote,
    sequence: row.sequence,
    clockIn: row.clockIn,
    clockOut: row.clockOut,
    isOpen: row.isOpen,
    hoursWorked,
    branch: row.branch,
    clockInLocation:
      row.clockInLat != null && row.clockInLng != null
        ? {
            latitude: row.clockInLat,
            longitude: row.clockInLng,
            accuracy: row.clockInAccuracy,
          }
        : null,
    clockOutLocation:
      row.clockOutLat != null && row.clockOutLng != null
        ? {
            latitude: row.clockOutLat,
            longitude: row.clockOutLng,
            accuracy: row.clockOutAccuracy,
          }
        : null,
  };
}

type DayStatus = "NOT_STARTED" | "ON_SHIFT" | "ENDED" | "ON_LEAVE";

function dayStatus(
  segments: ReturnType<typeof mapSegment>[],
): DayStatus {
  if (segments.length === 0) return "NOT_STARTED";
  if (segments.some((s) => s.isOpen)) return "ON_SHIFT";
  return "ENDED";
}

const leaveSelect = {
  id: true,
  leaveType: true,
  reason: true,
  startDate: true,
  endDate: true,
  days: true,
  reviewNotes: true,
} satisfies Prisma.LeaveRequestSelect;

type ApprovedLeave = Prisma.LeaveRequestGetPayload<{
  select: typeof leaveSelect;
}>;

function mapLeave(row: ApprovedLeave) {
  return {
    id: row.id,
    leaveType: row.leaveType,
    reason: row.reason,
    startDate: ymdFromDateOnly(row.startDate),
    endDate: ymdFromDateOnly(row.endDate),
    days: Number(row.days),
    reviewNotes: row.reviewNotes,
  };
}

class AttendanceService {
  private resolveClockLocation(
    dto: { location?: ClockLocationDtoType; manualLocation?: boolean },
    actor: JWTPayload,
  ): ClockLocationDtoType | null {
    if (dto.location) {
      if (dto.manualLocation) {
        throw new AppError(
          "Choose either GPS location or manual attendance",
          400,
        );
      }
      return dto.location;
    }

    if (actor.role === "SUPER_ADMIN" && dto.manualLocation === true) {
      return null;
    }

    throw new AppError("GPS location is required to record attendance", 400);
  }

  private async logManualLocation(
    tx: Prisma.TransactionClient,
    actor: JWTPayload,
    ipAddress: string | undefined,
    action: AuditAction,
    entityId: string,
    detail: Record<string, unknown>,
  ) {
    await tx.auditLog.create({
      data: {
        action,
        entityType: "ClockLog",
        entityId,
        actorName: actor.name,
        actorType: ActorType.USER,
        performedByUserId: actor.id,
        ipAddress: ipAddress ?? null,
        detail: {
          ...detail,
          locationCapture: "MANUAL_GPS_UNAVAILABLE",
        },
      },
    });
  }

  private assertCanClock(actor: JWTPayload) {
    if (actor.role !== "TECHNICIAN" && actor.role !== "SUPER_ADMIN") {
      throw new AppError("Only technicians and super admins can use attendance clock", 403);
    }
  }

  private actorWhere(actor: JWTPayload): Prisma.ClockLogWhereInput {
    if (actor.role === "TECHNICIAN") {
      return { technicianId: actor.id };
    }
    return { userId: actor.id };
  }

  private actorLeaveWhere(
    actor: JWTPayload,
  ): Prisma.LeaveRequestWhereInput {
    if (actor.role === "TECHNICIAN") {
      return { technicianId: actor.id };
    }
    return { userId: actor.id };
  }

  private actorCreateFields(
    actor: JWTPayload,
  ): { technicianId: string } | { userId: string } {
    if (actor.role === "TECHNICIAN") {
      return { technicianId: actor.id };
    }
    return { userId: actor.id };
  }

  private async requireBranch(actor: JWTPayload) {
    const branchId = await getActorPrimaryBranchId(actor);
    if (!branchId) {
      throw new AppError(
        "No branch assigned. Contact an admin to assign your branch before clocking in.",
        400,
      );
    }
    return branchId;
  }

  private async findApprovedLeaveForDate(actor: JWTPayload, date: Date) {
    return prisma.leaveRequest.findFirst({
      where: {
        ...this.actorLeaveWhere(actor),
        status: LeaveStatus.APPROVED,
        startDate: { lte: date },
        endDate: { gte: date },
      },
      select: leaveSelect,
      orderBy: { startDate: "desc" },
    });
  }

  async getToday(actor: JWTPayload) {
    this.assertCanClock(actor);
    const where = this.actorWhere(actor);
    const today = istTodayUtcMidnight();
    const asOf = new Date();
    const approvedLeave = await this.findApprovedLeaveForDate(actor, today);
    const rows = await prisma.clockLog.findMany({
      where: { ...where, date: today },
      select: segmentSelect,
      orderBy: [{ sequence: "asc" }, { clockIn: "asc" }],
    });
    const todaySegments = rows.map((row) => mapSegment(row, asOf));

    // IMPORTANT:
    // An open attendance session can "carry over" into the next calendar day
    // (e.g. clock-in after `autoClockOutTime`). In that case, todaySegments
    // might be empty even though the actor still has an active session.
    // The client must treat that as "ON_SHIFT" to avoid blocking
    // morning clock-in and to allow continuing the open session.
    const openSegments = await prisma.clockLog.findMany({
      where: { ...where, isOpen: true, clockOut: null },
      select: segmentSelect,
      orderBy: [{ date: "asc" }, { sequence: "asc" }],
    });

    let status: DayStatus;
    if (openSegments.length > 0) {
      status = "ON_SHIFT";
    } else {
      // If the shift started yesterday but the actor clocked out today,
      // the `clockLog.date` field still belongs to yesterday. In that case
      // today's `findMany({ date: today })` returns empty, and we must
      // treat it as ENDED (not NOT_STARTED).
      const end = new Date(today);
      end.setUTCDate(end.getUTCDate() + 1);
      const hasClosedToday = await prisma.clockLog.findFirst({
        where: { ...where, clockOut: { gte: today, lt: end } },
        select: { id: true },
      });

      status = todaySegments.length > 0 ? dayStatus(todaySegments) : hasClosedToday ? "ENDED" : approvedLeave ? "ON_LEAVE" : "NOT_STARTED";
    }
    const openSegmentsMapped = openSegments.map((row) =>
      mapSegment(row, asOf),
    );

    // Return the actual open segment even if its stored `date` isn't "today",
    // so the client can display the current session correctly.
    const byId = new Map<string, ReturnType<typeof mapSegment>>();
    for (const s of todaySegments) byId.set(s.id, s);
    for (const s of openSegmentsMapped) byId.set(s.id, s);
    const segments = [...byId.values()].sort((a, b) => {
      if (a.date !== b.date) return a.date.localeCompare(b.date);
      return (a.sequence ?? 0) - (b.sequence ?? 0);
    });
    return {
      date: istYmd(new Date()),
      status,
      canMorningClockIn: status === "NOT_STARTED",
      canVisitClockIn: status === "ON_SHIFT",
      canEveningClockOut: status === "ON_SHIFT",
      leave: approvedLeave ? mapLeave(approvedLeave) : null,
      segments,
    };
  }

  async getHistory(query: MyAttendanceHistoryQueryDtoType, actor: JWTPayload) {
    this.assertCanClock(actor);
    const where = this.actorWhere(actor);
    const page = query.page;
    const limit = query.limit;
    const skip = (page - 1) * limit;

    const [clockGroups, approvedLeaves] = await Promise.all([
      prisma.clockLog.groupBy({
        by: ["date"],
        where,
        _count: { _all: true },
        orderBy: { date: "desc" },
      }),
      prisma.leaveRequest.findMany({
        where: {
          ...this.actorLeaveWhere(actor),
          status: LeaveStatus.APPROVED,
        },
        select: leaveSelect,
        orderBy: { startDate: "desc" },
      }),
    ]);

    const leavesByDate = new Map<string, ReturnType<typeof mapLeave>>();
    for (const leave of approvedLeaves) {
      let ymd = ymdFromDateOnly(leave.startDate);
      const end = ymdFromDateOnly(leave.endDate);
      while (ymd <= end) {
        leavesByDate.set(ymd, mapLeave(leave));
        ymd = addCalendarDaysYmd(ymd, 1);
      }
    }

    const dateKeys = new Set<string>();
    for (const group of clockGroups) dateKeys.add(ymdFromDateOnly(group.date));
    for (const ymd of leavesByDate.keys()) dateKeys.add(ymd);
    const pagedDateKeys = [...dateKeys]
      .sort((a, b) => b.localeCompare(a))
      .slice(skip, skip + limit);

    const dates = pagedDateKeys.map((ymd) => new Date(`${ymd}T00:00:00.000Z`));
    const rows =
      dates.length === 0
        ? []
        : await prisma.clockLog.findMany({
            where: { ...where, date: { in: dates } },
            select: segmentSelect,
            orderBy: [{ date: "desc" }, { sequence: "asc" }],
          });

    const byDate = new Map<string, ReturnType<typeof mapSegment>[]>();
    for (const row of rows) {
      const key = ymdFromDateOnly(row.date);
      const list = byDate.get(key) ?? [];
      list.push(mapSegment(row));
      byDate.set(key, list);
    }

    const data = pagedDateKeys.map((dateKey) => {
      const segments = byDate.get(dateKey) ?? [];
      const leave = leavesByDate.get(dateKey) ?? null;
      return {
        date: dateKey,
        status: segments.length > 0 ? dayStatus(segments) : "ON_LEAVE",
        leave,
        segments,
      };
    });

    return {
      data,
      meta: {
        total: dateKeys.size,
        page,
        limit,
        totalPages: Math.max(1, Math.ceil(dateKeys.size / limit)),
      },
    };
  }

  async morningClockIn(
    dto: MorningClockInDtoType,
    actor: JWTPayload,
    ipAddress?: string,
  ) {
    this.assertCanClock(actor);
    const where = this.actorWhere(actor);
    const today = istTodayUtcMidnight();
    const branchId = await this.requireBranch(actor);
    const location = this.resolveClockLocation(dto, actor);

    const created = await prisma.$transaction(async (tx) => {
      // Serialize all clock actions for this actor
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`attendance:${actor.id}`}))`;

      const openAny = await tx.clockLog.findFirst({
        where: { ...where, isOpen: true, clockOut: null },
        select: { id: true },
      });
      if (openAny) {
        throw new AppError(
          "You already have an open attendance session. Clock out or continue from Attendance.",
          400,
        );
      }

      const existingToday = await tx.clockLog.findFirst({
        where: { ...where, date: today },
        select: { id: true },
      });
      if (existingToday) {
        throw new AppError(
          "Attendance for today already started. Use visit clock-in or evening clock-out.",
          400,
        );
      }

      const leaveToday = await tx.leaveRequest.findFirst({
        where: {
          ...this.actorLeaveWhere(actor),
          status: LeaveStatus.APPROVED,
          startDate: { lte: today },
          endDate: { gte: today },
        },
        select: { id: true, leaveType: true },
      });
      if (leaveToday) {
        throw new AppError(
          `Attendance cannot be started because approved ${leaveToday.leaveType.toLowerCase()} leave exists for today.`,
          400,
        );
      }

      const created = await tx.clockLog.create({
        data: {
          ...this.actorCreateFields(actor),
          branchId,
          date: today,
          kind: "MORNING",
          sequence: 1,
          placeName: dto.placeName.trim(),
          clockIn: new Date(),
          isOpen: true,
          clockInLat: location?.latitude ?? null,
          clockInLng: location?.longitude ?? null,
          clockInAccuracy: location?.accuracy ?? null,
        },
        select: segmentSelect,
      });
      if (!location) {
        await this.logManualLocation(
          tx,
          actor,
          ipAddress,
          AuditAction.CLOCK_IN,
          created.id,
          { kind: "MORNING", branchId, placeName: dto.placeName.trim() },
        );
      }
      return created;
    });

    return {
      segment: mapSegment(created),
      ...(await this.getToday(actor)),
    };
  }

  async visitClockIn(
    dto: VisitClockInDtoType,
    actor: JWTPayload,
    ipAddress?: string,
  ) {
    this.assertCanClock(actor);
    const where = this.actorWhere(actor);
    const today = istTodayUtcMidnight();
    const branchId = await this.requireBranch(actor);
    const location = this.resolveClockLocation(dto, actor);
    const placeName = dto.placeName.trim();
    const internalNote = dto.internalNote?.trim() || null;
    const now = new Date();

    const created = await prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`attendance:${actor.id}`}))`;

      const open = await tx.clockLog.findFirst({
        where: {
          ...where,
          isOpen: true,
          clockOut: null,
        },
        orderBy: { sequence: "desc" },
        select: { id: true, placeName: true },
      });
      if (!open) {
        throw new AppError("No open attendance session to continue", 400);
      }

      const maxSeq = await tx.clockLog.aggregate({
        where: { ...where, date: today },
        _max: { sequence: true },
      });
      const nextSequence = (maxSeq._max.sequence ?? 0) + 1;

      await tx.clockLog.update({
        where: { id: open.id },
        data: {
          clockOut: now,
          isOpen: false,
          // Auto-close: left this segment's place (evening still asks for end place)
          clockOutPlaceName: open.placeName,
          clockOutLat: location?.latitude ?? null,
          clockOutLng: location?.longitude ?? null,
          clockOutAccuracy: location?.accuracy ?? null,
        },
      });

      const created = await tx.clockLog.create({
        data: {
          ...this.actorCreateFields(actor),
          branchId,
          date: today,
          kind: "VISIT",
          sequence: nextSequence,
          placeName,
          internalNote,
          clockIn: now,
          isOpen: true,
          clockInLat: location?.latitude ?? null,
          clockInLng: location?.longitude ?? null,
          clockInAccuracy: location?.accuracy ?? null,
        },
        select: segmentSelect,
      });
      if (!location) {
        await this.logManualLocation(
          tx,
          actor,
          ipAddress,
          AuditAction.CLOCK_IN,
          created.id,
          {
            kind: "VISIT",
            branchId,
            placeName,
            closedPreviousSegmentId: open.id,
          },
        );
      }
      return created;
    });

    return {
      segment: mapSegment(created),
      ...(await this.getToday(actor)),
    };
  }

  async eveningClockOut(
    dto: EveningClockOutDtoType,
    actor: JWTPayload,
    ipAddress?: string,
  ) {
    this.assertCanClock(actor);
    const where = this.actorWhere(actor);
    const location = this.resolveClockLocation(dto, actor);
    const placeName = dto.placeName.trim();

    await prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`attendance:${actor.id}`}))`;

      const open = await tx.clockLog.findFirst({
        where: {
          ...where,
          isOpen: true,
          clockOut: null,
        },
        orderBy: { sequence: "desc" },
        select: { id: true, clockIn: true },
      });
      if (!open) {
        throw new AppError("No open attendance session to clock out", 400);
      }

      const now = new Date();
      if (now.getTime() < open.clockIn.getTime()) {
        throw new AppError("Clock-out time is invalid", 400);
      }

      await tx.clockLog.update({
        where: { id: open.id },
        data: {
          clockOut: now,
          isOpen: false,
          clockOutPlaceName: placeName,
          clockOutLat: location?.latitude ?? null,
          clockOutLng: location?.longitude ?? null,
          clockOutAccuracy: location?.accuracy ?? null,
        },
      });
      if (!location) {
        await this.logManualLocation(
          tx,
          actor,
          ipAddress,
          AuditAction.CLOCK_OUT,
          open.id,
          { kind: "EVENING", placeName },
        );
      }
    });

    return this.getToday(actor);
  }

  private mapSettings(row: {
    autoClockOutEnabled: boolean;
    autoClockOutTime: string;
  }) {
    return {
      autoClockOutEnabled: row.autoClockOutEnabled,
      autoClockOutTime: row.autoClockOutTime,
    };
  }

  async getOrCreateSettings() {
    const existing = await prisma.attendanceSettings.findUnique({
      where: { id: "default" },
    });
    if (existing) return this.mapSettings(existing);
    const created = await prisma.attendanceSettings.create({
      data: {
        id: "default",
        autoClockOutEnabled: true,
        autoClockOutTime: "18:00",
      },
    });
    return this.mapSettings(created);
  }

  async updateSettings(dto: UpdateAttendanceSettingsDtoType) {
    await this.getOrCreateSettings();
    const updated = await prisma.attendanceSettings.update({
      where: { id: "default" },
      data: {
        ...(dto.autoClockOutEnabled !== undefined && {
          autoClockOutEnabled: dto.autoClockOutEnabled,
        }),
        ...(dto.autoClockOutTime !== undefined && {
          autoClockOutTime: dto.autoClockOutTime,
        }),
      },
    });
    const mapped = this.mapSettings(updated);
    await this.autoClockOutOverdue();
    return mapped;
  }

  /**
   * Close open segments whose auto clock-out cutoff (settings time on that
   * IST calendar day, or the next day if they clocked in after it) is past.
   */
  async autoClockOutOverdue(now = new Date()): Promise<number> {
    const settings = await this.getOrCreateSettings();
    if (!settings.autoClockOutEnabled) return 0;

    const open = await prisma.clockLog.findMany({
      where: { isOpen: true, clockOut: null },
      select: { id: true, date: true, clockIn: true },
    });
    if (open.length === 0) return 0;

    const toClose: { id: string; clockOut: Date }[] = [];
    for (const row of open) {
      const cutoff = autoClockOutCutoff(
        ymdFromDateOnly(row.date),
        row.clockIn,
        settings.autoClockOutTime,
      );
      if (!cutoff) continue;
      if (
        now.getTime() >= cutoff.getTime() &&
        row.clockIn.getTime() < cutoff.getTime()
      ) {
        toClose.push({ id: row.id, clockOut: cutoff });
      }
    }
    if (toClose.length === 0) return 0;

    // Only close rows that are still open — never overwrite a manual clock-out.
    const results = await prisma.$transaction(
      toClose.map((row) =>
        prisma.clockLog.updateMany({
          where: { id: row.id, isOpen: true, clockOut: null },
          data: {
            isOpen: false,
            clockOut: row.clockOut,
            clockOutPlaceName: "Auto clock-out",
          },
        }),
      ),
    );
    return results.reduce((n, r) => n + r.count, 0);
  }
}

function autoClockOutCutoff(
  dateYmd: string,
  clockIn: Date,
  hm: string,
): Date | null {
  let cutoff = combineIstDateTime(dateYmd, hm);
  if (!cutoff) return null;
  if (clockIn.getTime() >= cutoff.getTime()) {
    cutoff = combineIstDateTime(addCalendarDaysYmd(dateYmd, 1), hm);
  }
  return cutoff;
}

export default new AttendanceService();
