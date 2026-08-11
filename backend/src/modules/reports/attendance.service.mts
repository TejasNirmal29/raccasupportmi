import { prisma } from "@/lib/prisma.mts";
import { AppError } from "@/middlewares/error.middleware.mts";
import type { JWTPayload } from "@/lib/jwt.mts";
import {
  assertUserCanAccessBranch,
  getTechnicianPrimaryBranchId,
  resolveBranchFilter,
} from "@/lib/branch-scope.mts";
import {
  buildTemplateWorkbook,
  parseSpreadsheetBuffer,
} from "@/utils/spreadsheetImport.mts";
import { istYmd } from "@/utils/istDate.mts";
import type {
  AttendanceListQueryDtoType,
  BulkAttendanceCreateResult,
  BulkAttendanceRowError,
  UpdateAttendanceDtoType,
} from "./attendance.dto.mts";
import { ATTENDANCE_SHEET_ALIASES } from "./attendance.dto.mts";
import type { Prisma } from "@prisma/client.ts";

function mapAttendanceRow(row: {
  id: string;
  date: Date;
  clockIn: Date;
  clockOut: Date | null;
  isOpen: boolean;
  branchId: string;
  clockInLat: number | null;
  clockInLng: number | null;
  clockInAccuracy: number | null;
  clockOutLat: number | null;
  clockOutLng: number | null;
  clockOutAccuracy: number | null;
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
    // Stable calendar day for clients (avoid local TZ shift on @db.Date)
    date:
      row.date instanceof Date
        ? row.date.toISOString().slice(0, 10)
        : row.date,
    clockIn: row.clockIn,
    clockOut: row.clockOut,
    isOpen: row.isOpen,
    hoursWorked,
    branchId: row.branchId,
    branch: row.branch,
    technician: row.technician,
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

function toDateOnly(ymd: string): Date {
  return new Date(`${ymd}T00:00:00.000Z`);
}

/** Combine YYYY-MM-DD + HH:mm using India Standard Time (+05:30). */
function combineIstDateTime(ymd: string, timeRaw: string): Date | null {
  const time = String(timeRaw || "")
    .trim()
    .replace(/\./g, ":");
  const m = time.match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?$/);
  if (!m) return null;
  const hh = String(m[1]).padStart(2, "0");
  const mm = m[2];
  const ss = m[3] ?? "00";
  const d = new Date(`${ymd}T${hh}:${mm}:${ss}+05:30`);
  return Number.isNaN(d.getTime()) ? null : d;
}

function ymdFromCell(raw: string): string | null {
  const s = String(raw || "").trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  // "YYYY-MM-DD HH:mm" from Excel date+time cells
  const dt = s.match(/^(\d{4}-\d{2}-\d{2})\s+\d{1,2}:\d{2}/);
  if (dt) return dt[1]!;
  const m = s.match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{4})$/);
  if (m) {
    const dd = m[1]!.padStart(2, "0");
    const mm = m[2]!.padStart(2, "0");
    const yyyy = m[3]!;
    return `${yyyy}-${mm}-${dd}`;
  }
  const parsed = new Date(s);
  if (!Number.isNaN(parsed.getTime()) && s.length > 8) {
    return parsed.toISOString().slice(0, 10);
  }
  return null;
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

  async buildBulkTemplate(actor: JWTPayload): Promise<Buffer> {
    const branchFilter = await resolveBranchFilter(actor, undefined);
    const techs = await prisma.technician.findMany({
      where: {
        isActive: true,
        ...("branchId" in branchFilter
          ? {
              technicianBranches: {
                some: { branchId: branchFilter.branchId as string },
              },
            }
          : {}),
      },
      select: {
        techId: true,
        fullName: true,
        technicianBranches: {
          where: { isPrimary: true },
          take: 1,
          select: { branch: { select: { name: true, code: true } } },
        },
      },
      orderBy: { techId: "asc" },
      take: 500,
    });

    const today = istYmd(new Date());
    const sampleTech = techs[0]?.techId ?? "TECH-0001";

    return buildTemplateWorkbook({
      sheetName: "1_Fill_Attendance",
      guide: {
        title: "Racca CRM — Attendance bulk upload (fill this tab only)",
        lines: [
          "TABS: 1_Fill_Attendance = your rows · 2_Technicians = Employee IDs · 4_Read_Me = help.",
          "REQUIRED: techId · date (YYYY-MM-DD) · clockIn (HH:mm, India time).",
          "OPTIONAL: clockOut (HH:mm). Leave blank if still open.",
          "One row = one technician per day. Same techId+date again UPDATES that day.",
          "Times use India Standard Time (IST, +05:30). Example: 09:30 and 18:00.",
        ],
      },
      columns: [
        {
          key: "techId",
          header: "techId",
          required: true,
          width: 14,
          sample: sampleTech,
          help: "Employee ID only (e.g. TECH-0001) — see tab 2_Technicians",
        },
        {
          key: "date",
          header: "date",
          required: true,
          width: 14,
          sample: today,
          help: "Attendance date as YYYY-MM-DD",
        },
        {
          key: "clockIn",
          header: "clockIn",
          required: true,
          width: 12,
          sample: "09:30",
          help: "Clock-in time HH:mm (IST)",
        },
        {
          key: "clockOut",
          header: "clockOut",
          required: false,
          width: 12,
          sample: "18:00",
          help: "Clock-out time HH:mm (IST) — optional",
        },
      ],
      listSheets: [
        {
          name: "2_Technicians",
          columnHeader: "techId | name | branch (copy techId only into Fill tab)",
          values: techs.map((t) => {
            const branch =
              t.technicianBranches[0]?.branch?.code ||
              t.technicianBranches[0]?.branch?.name ||
              "";
            return `${t.techId}  |  ${t.fullName}${branch ? `  |  ${branch}` : ""}`;
          }),
        },
      ],
      instructions: [
        "Fill ONLY tab 1_Fill_Attendance.",
        "techId must match an active technician. Use the ID only (TECH-0001).",
        "date format: YYYY-MM-DD (example 2026-08-11).",
        "clockIn / clockOut format: HH:mm in India time (example 09:30).",
        "Blank clockOut keeps the session open.",
        "Same techId + date again will UPDATE the existing attendance row.",
        "Upload the whole .xlsx from Attendance → Bulk upload. Max 500 rows.",
      ],
    });
  }

  async bulkCreateFromSheet(
    buffer: Buffer,
    fileName: string,
    actor: JWTPayload,
  ): Promise<BulkAttendanceCreateResult> {
    const sheetRows = await parseSpreadsheetBuffer(
      buffer,
      fileName,
      ATTENDANCE_SHEET_ALIASES,
      {
        preferredSheetNames: [
          "1_Fill_Attendance",
          "Fill Attendance",
          "Attendance",
          "Data",
        ],
      },
    );

    const created: BulkAttendanceCreateResult["created"] = [];
    const updated: BulkAttendanceCreateResult["updated"] = [];
    const failed: BulkAttendanceRowError[] = [];
    const seenKeys = new Set<string>();

    const techIds = [
      ...new Set(
        sheetRows
          .map((r) =>
            String(r.techId || "")
              .split("|")[0]!
              .trim()
              .toUpperCase(),
          )
          .filter(Boolean),
      ),
    ];
    const techRows = techIds.length
      ? await prisma.technician.findMany({
          where: {
            OR: techIds.map((id) => ({
              techId: { equals: id, mode: "insensitive" as const },
            })),
          },
          select: { id: true, techId: true, isActive: true },
        })
      : [];
    const techById = new Map(
      techRows.map((t) => [t.techId.trim().toUpperCase(), t]),
    );

    for (let i = 0; i < sheetRows.length; i++) {
      const raw = sheetRows[i]!;
      const excelRow = Number(raw.__excelRow) || undefined;
      const techIdRaw = String(raw.techId || "")
        .split("|")[0]!
        .trim()
        .toUpperCase();
      const dateYmd = ymdFromCell(String(raw.date || ""));
      const clockInRaw = String(raw.clockIn || "").trim();
      const clockOutRaw = String(raw.clockOut || "").trim();

      const errors: string[] = [];
      if (!techIdRaw) errors.push("techId is required");
      if (!dateYmd) errors.push("date must be YYYY-MM-DD (or DD/MM/YYYY)");
      if (!clockInRaw) errors.push("clockIn is required (HH:mm)");

      const tech = techIdRaw ? techById.get(techIdRaw) : undefined;
      if (techIdRaw && !tech) {
        errors.push(`Unknown techId "${techIdRaw}"`);
      } else if (tech && !tech.isActive) {
        errors.push(`Technician ${techIdRaw} is inactive`);
      }

      const clockIn =
        dateYmd && clockInRaw
          ? combineIstDateTime(dateYmd, clockInRaw)
          : null;
      if (clockInRaw && !clockIn) {
        errors.push("clockIn must be HH:mm (e.g. 09:30)");
      }

      let clockOut: Date | null = null;
      if (clockOutRaw) {
        clockOut = dateYmd ? combineIstDateTime(dateYmd, clockOutRaw) : null;
        if (!clockOut) errors.push("clockOut must be HH:mm (e.g. 18:00)");
        else if (clockIn && clockOut.getTime() < clockIn.getTime()) {
          // Overnight shift (matches Attendance UI edit)
          clockOut = new Date(clockOut.getTime() + 24 * 60 * 60 * 1000);
        }
      }

      if (dateYmd && techIdRaw) {
        const key = `${techIdRaw}|${dateYmd}`;
        if (seenKeys.has(key)) {
          errors.push(`Duplicate row for ${techIdRaw} on ${dateYmd}`);
        } else {
          seenKeys.add(key);
        }
      }

      if (errors.length || !tech || !dateYmd || !clockIn) {
        failed.push({
          index: i,
          excelRow,
          techId: techIdRaw || null,
          errors: errors.length ? errors : ["Invalid row"],
        });
        continue;
      }

      try {
        const branchId = await getTechnicianPrimaryBranchId(tech.id);
        if (!branchId) {
          failed.push({
            index: i,
            excelRow,
            techId: tech.techId,
            errors: ["Technician has no primary branch assigned"],
          });
          continue;
        }
        await assertUserCanAccessBranch(actor, branchId);

        const date = toDateOnly(dateYmd);
        const existing = await prisma.clockLog.findUnique({
          where: {
            technicianId_date: { technicianId: tech.id, date },
          },
          select: { id: true },
        });

        if (existing) {
          const row = await prisma.clockLog.update({
            where: { id: existing.id },
            data: {
              clockIn,
              clockOut,
              isOpen: clockOut == null,
              branchId,
            },
            select: { id: true },
          });
          updated.push({ id: row.id, techId: tech.techId, date: dateYmd });
        } else {
          const row = await prisma.clockLog.create({
            data: {
              technicianId: tech.id,
              date,
              clockIn,
              clockOut,
              isOpen: clockOut == null,
              branchId,
            },
            select: { id: true },
          });
          created.push({ id: row.id, techId: tech.techId, date: dateYmd });
        }
      } catch (err) {
        failed.push({
          index: i,
          excelRow,
          techId: tech.techId,
          errors: [err instanceof Error ? err.message : "Save failed"],
        });
      }
    }

    return {
      totalSubmitted: sheetRows.length,
      totalCreated: created.length,
      totalUpdated: updated.length,
      totalFailed: failed.length,
      created,
      updated,
      failed,
    };
  }
}

export default new AttendanceReportService();
