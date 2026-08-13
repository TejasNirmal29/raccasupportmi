// src/modules/attendance/service.mts
import { prisma } from "@/lib/prisma.mts";
import { AppError } from "@/middlewares/error.middleware.mts";
import type { JWTPayload } from "@/lib/jwt.mts";
import { getTechnicianPrimaryBranchId } from "@/lib/branch-scope.mts";
import { istTodayUtcMidnight, istYmd } from "@/utils/istDate.mts";
import type {
  EveningClockOutDtoType,
  MorningClockInDtoType,
  MyAttendanceHistoryQueryDtoType,
  VisitClockInDtoType,
} from "./dto.mts";
import type { Prisma } from "@prisma/client.ts";

const segmentSelect = {
  id: true,
  date: true,
  kind: true,
  placeName: true,
  clockOutPlaceName: true,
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
) {
  const hoursWorked =
    row.clockOut != null
      ? Math.round(
          ((row.clockOut.getTime() - row.clockIn.getTime()) / 3_600_000) * 100,
        ) / 100
      : null;
  return {
    id: row.id,
    date:
      row.date instanceof Date
        ? row.date.toISOString().slice(0, 10)
        : String(row.date).slice(0, 10),
    kind: row.kind,
    placeName: row.placeName,
    clockOutPlaceName: row.clockOutPlaceName,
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

type DayStatus = "NOT_STARTED" | "ON_SHIFT" | "ENDED";

function dayStatus(
  segments: ReturnType<typeof mapSegment>[],
): DayStatus {
  if (segments.length === 0) return "NOT_STARTED";
  if (segments.some((s) => s.isOpen)) return "ON_SHIFT";
  return "ENDED";
}

class AttendanceService {
  private assertTechnician(actor: JWTPayload) {
    if (actor.role !== "TECHNICIAN") {
      throw new AppError("Only technicians can use this attendance module", 403);
    }
  }

  private async requireBranch(technicianId: string) {
    const branchId = await getTechnicianPrimaryBranchId(technicianId);
    if (!branchId) {
      throw new AppError(
        "No branch assigned. Contact an admin to assign your branch before clocking in.",
        400,
      );
    }
    return branchId;
  }

  async getToday(actor: JWTPayload) {
    this.assertTechnician(actor);
    const today = istTodayUtcMidnight();
    const rows = await prisma.clockLog.findMany({
      where: { technicianId: actor.id, date: today },
      select: segmentSelect,
      orderBy: [{ sequence: "asc" }, { clockIn: "asc" }],
    });
    const segments = rows.map(mapSegment);
    const status = dayStatus(segments);
    return {
      date: istYmd(new Date()),
      status,
      canMorningClockIn: status === "NOT_STARTED",
      canVisitClockIn: status === "ON_SHIFT",
      canEveningClockOut: status === "ON_SHIFT",
      segments,
    };
  }

  async getHistory(query: MyAttendanceHistoryQueryDtoType, actor: JWTPayload) {
    this.assertTechnician(actor);
    const page = query.page;
    const limit = query.limit;
    const skip = (page - 1) * limit;

    const grouped = await prisma.clockLog.groupBy({
      by: ["date"],
      where: { technicianId: actor.id },
      _count: { _all: true },
      orderBy: { date: "desc" },
      skip,
      take: limit,
    });

    const totalGroups = await prisma.clockLog.groupBy({
      by: ["date"],
      where: { technicianId: actor.id },
    });

    const dates = grouped.map((g) => g.date);
    const rows =
      dates.length === 0
        ? []
        : await prisma.clockLog.findMany({
            where: { technicianId: actor.id, date: { in: dates } },
            select: segmentSelect,
            orderBy: [{ date: "desc" }, { sequence: "asc" }],
          });

    const byDate = new Map<string, ReturnType<typeof mapSegment>[]>();
    for (const row of rows) {
      const key =
        row.date instanceof Date
          ? row.date.toISOString().slice(0, 10)
          : String(row.date).slice(0, 10);
      const list = byDate.get(key) ?? [];
      list.push(mapSegment(row));
      byDate.set(key, list);
    }

    const data = grouped.map((g) => {
      const dateKey =
        g.date instanceof Date
          ? g.date.toISOString().slice(0, 10)
          : String(g.date).slice(0, 10);
      const segments = byDate.get(dateKey) ?? [];
      return {
        date: dateKey,
        status: dayStatus(segments),
        segments,
      };
    });

    return {
      data,
      meta: {
        total: totalGroups.length,
        page,
        limit,
        totalPages: Math.max(1, Math.ceil(totalGroups.length / limit)),
      },
    };
  }

  async morningClockIn(dto: MorningClockInDtoType, actor: JWTPayload) {
    this.assertTechnician(actor);
    const today = istTodayUtcMidnight();
    const branchId = await this.requireBranch(actor.id);
    const location = dto.location;

    const created = await prisma.$transaction(async (tx) => {
      // Serialize all clock actions for this technician
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`attendance:${actor.id}`}))`;

      const openAny = await tx.clockLog.findFirst({
        where: { technicianId: actor.id, isOpen: true, clockOut: null },
        select: { id: true },
      });
      if (openAny) {
        throw new AppError(
          "You already have an open attendance session. Clock out or continue from Attendance.",
          400,
        );
      }

      const existingToday = await tx.clockLog.findFirst({
        where: { technicianId: actor.id, date: today },
        select: { id: true },
      });
      if (existingToday) {
        throw new AppError(
          "Attendance for today already started. Use visit clock-in or evening clock-out.",
          400,
        );
      }

      return tx.clockLog.create({
        data: {
          technicianId: actor.id,
          branchId,
          date: today,
          kind: "MORNING",
          sequence: 1,
          placeName: dto.placeName.trim(),
          clockIn: new Date(),
          isOpen: true,
          clockInLat: location.latitude,
          clockInLng: location.longitude,
          clockInAccuracy: location.accuracy ?? null,
        },
        select: segmentSelect,
      });
    });

    return {
      segment: mapSegment(created),
      ...(await this.getToday(actor)),
    };
  }

  async visitClockIn(dto: VisitClockInDtoType, actor: JWTPayload) {
    this.assertTechnician(actor);
    const today = istTodayUtcMidnight();
    const branchId = await this.requireBranch(actor.id);
    const location = dto.location;
    const placeName = dto.placeName.trim();
    const now = new Date();

    const created = await prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`attendance:${actor.id}`}))`;

      const morning = await tx.clockLog.findFirst({
        where: { technicianId: actor.id, date: today, kind: "MORNING" },
        select: { id: true },
      });
      if (!morning) {
        throw new AppError(
          "Morning clock-in is required before visit clock-in",
          400,
        );
      }

      const open = await tx.clockLog.findFirst({
        where: {
          technicianId: actor.id,
          date: today,
          isOpen: true,
          clockOut: null,
        },
        orderBy: { sequence: "desc" },
        select: { id: true, placeName: true },
      });
      if (!open) {
        throw new AppError(
          "Today's shift has already ended. Start again tomorrow with morning clock-in.",
          400,
        );
      }

      const maxSeq = await tx.clockLog.aggregate({
        where: { technicianId: actor.id, date: today },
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
          clockOutLat: location.latitude,
          clockOutLng: location.longitude,
          clockOutAccuracy: location.accuracy ?? null,
        },
      });

      return tx.clockLog.create({
        data: {
          technicianId: actor.id,
          branchId,
          date: today,
          kind: "VISIT",
          sequence: nextSequence,
          placeName,
          clockIn: now,
          isOpen: true,
          clockInLat: location.latitude,
          clockInLng: location.longitude,
          clockInAccuracy: location.accuracy ?? null,
        },
        select: segmentSelect,
      });
    });

    return {
      segment: mapSegment(created),
      ...(await this.getToday(actor)),
    };
  }

  async eveningClockOut(dto: EveningClockOutDtoType, actor: JWTPayload) {
    this.assertTechnician(actor);
    const today = istTodayUtcMidnight();
    const location = dto.location;
    const placeName = dto.placeName.trim();

    await prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`attendance:${actor.id}`}))`;

      const open = await tx.clockLog.findFirst({
        where: {
          technicianId: actor.id,
          date: today,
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
          clockOutLat: location.latitude,
          clockOutLng: location.longitude,
          clockOutAccuracy: location.accuracy ?? null,
        },
      });
    });

    return this.getToday(actor);
  }
}

export default new AttendanceService();
