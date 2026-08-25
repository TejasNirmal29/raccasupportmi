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
import {
  segmentHoursWorked,
  sumHoursFromIntervals,
} from "@/utils/attendanceHours.mts";
import { BRAND, XL, buildCsv, fmtDate } from "@/utils/exportTheme.mts";
import ExcelJS from "exceljs";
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
  kind: string;
  placeName: string | null;
  clockOutPlaceName?: string | null;
  sequence: number;
  branchId: string;
  technicianId?: string | null;
  userId?: string | null;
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
  } | null;
  user?: {
    id: string;
    name: string;
    email: string | null;
  } | null;
}) {
  const hoursWorked = segmentHoursWorked(row.clockIn, row.clockOut, {
    isOpen: row.isOpen,
  });
  return {
    id: row.id,
    // Stable calendar day for clients (avoid local TZ shift on @db.Date)
    date:
      row.date instanceof Date
        ? row.date.toISOString().slice(0, 10)
        : row.date,
    kind: row.kind,
    placeName: row.placeName,
    clockOutPlaceName: row.clockOutPlaceName ?? null,
    sequence: row.sequence,
    clockIn: row.clockIn,
    clockOut: row.clockOut,
    isOpen: row.isOpen,
    hoursWorked,
    branchId: row.branchId,
    branch: row.branch,
    technician: row.technician,
    user: row.user ?? null,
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
  user: {
    select: {
      id: true,
      name: true,
      email: true,
    },
  },
  branch: { select: { id: true, name: true, code: true } },
} satisfies Prisma.ClockLogInclude;

function dayActorKey(k: {
  date: Date | string;
  technicianId: string | null;
  userId?: string | null;
}) {
  const date =
    k.date instanceof Date
      ? k.date.toISOString().slice(0, 10)
      : String(k.date).slice(0, 10);
  if (k.technicianId) return `t:${k.technicianId}|${date}`;
  if (k.userId) return `u:${k.userId}|${date}`;
  return `unknown|${date}`;
}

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
  private async buildListWhere(
    query: AttendanceListQueryDtoType,
    actor: JWTPayload,
  ): Promise<Prisma.ClockLogWhereInput> {
    const branchFilter = await resolveBranchFilter(actor, query.branchId);
    return {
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
            OR: [
              {
                technician: {
                  OR: [
                    {
                      fullName: {
                        contains: query.search.trim(),
                        mode: "insensitive" as const,
                      },
                    },
                    {
                      techId: {
                        contains: query.search.trim(),
                        mode: "insensitive" as const,
                      },
                    },
                  ],
                },
              },
              {
                user: {
                  OR: [
                    {
                      name: {
                        contains: query.search.trim(),
                        mode: "insensitive" as const,
                      },
                    },
                    {
                      email: {
                        contains: query.search.trim(),
                        mode: "insensitive" as const,
                      },
                    },
                  ],
                },
              },
            ],
          }
        : {}),
    };
  }

  private flattenExportRow(
    row: ReturnType<typeof mapAttendanceRow>,
  ): Record<string, string | number | null> {
    const fmtTime = (d: Date | string | null | undefined) => {
      if (!d) return "";
      return new Date(d).toLocaleTimeString("en-IN", {
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
        timeZone: "Asia/Kolkata",
      });
    };
    const loc = (
      p: {
        latitude: number;
        longitude: number;
        accuracy: number | null;
      } | null,
    ) =>
      p
        ? `${p.latitude.toFixed(6)}, ${p.longitude.toFixed(6)}${
            p.accuracy != null ? ` (±${Math.round(p.accuracy)}m)` : ""
          }`
        : "";

    return {
      Date: String(row.date).slice(0, 10),
      "Tech ID": row.technician?.techId ?? (row.user ? "ADMIN" : ""),
      Technician: row.technician?.fullName ?? row.user?.name ?? "",
      City: row.technician?.city ?? "",
      Branch: row.branch?.name ?? "",
      "Branch Code": row.branch?.code ?? "",
      Kind: row.kind === "VISIT" ? "Visit" : "Morning",
      Place: row.placeName ?? "",
      Sequence: row.sequence,
      "Clock In": fmtTime(row.clockIn),
      "Clock Out": fmtTime(row.clockOut),
      Hours: row.hoursWorked ?? "",
      Status: row.isOpen ? "Open" : "Closed",
      "In Location": loc(row.clockInLocation),
      "Out Location": loc(row.clockOutLocation),
      "Clock In (ISO)": row.clockIn ? new Date(row.clockIn).toISOString() : "",
      "Clock Out (ISO)": row.clockOut
        ? new Date(row.clockOut).toISOString()
        : "",
    };
  }

  async list(query: AttendanceListQueryDtoType, actor: JWTPayload) {
    const page = query.page;
    const limit = query.limit;
    const skip = (page - 1) * limit;

    // Day grouping ignores per-segment isOpen; status is applied at day level below.
    const { status: _ignoredStatus, ...restQuery } = query;
    const baseWhere = await this.buildListWhere(
      { ...restQuery, status: undefined },
      actor,
    );

    const allDayKeys = await prisma.clockLog.groupBy({
      by: ["date", "technicianId", "userId"],
      where: baseWhere,
      _count: { _all: true },
      orderBy: [{ date: "desc" }, { technicianId: "asc" }, { userId: "asc" }],
    });

    const openDayKeys = await prisma.clockLog.groupBy({
      by: ["date", "technicianId", "userId"],
      where: { ...baseWhere, isOpen: true },
      orderBy: [{ date: "desc" }, { technicianId: "asc" }, { userId: "asc" }],
    });
    const openKeySet = new Set(openDayKeys.map((k) => dayActorKey(k)));

    let filteredKeys = allDayKeys;
    if (query.status === "open") {
      filteredKeys = allDayKeys.filter((k) => openKeySet.has(dayActorKey(k)));
    } else if (query.status === "closed") {
      filteredKeys = allDayKeys.filter((k) => !openKeySet.has(dayActorKey(k)));
    }

    const totalDays = filteredKeys.length;
    const pageKeys = filteredKeys.slice(skip, skip + limit);

    const segments =
      pageKeys.length === 0
        ? []
        : await prisma.clockLog.findMany({
            where: {
              AND: [
                baseWhere,
                {
                  OR: pageKeys.map((k) => ({
                    date: k.date,
                    ...(k.technicianId
                      ? { technicianId: k.technicianId }
                      : { userId: k.userId }),
                  })),
                },
              ],
            },
            include: attendanceInclude,
            orderBy: [
              { date: "desc" },
              { technicianId: "asc" },
              { userId: "asc" },
              { sequence: "asc" },
              { clockIn: "asc" },
            ],
          });

    const byDay = new Map<string, ReturnType<typeof mapAttendanceRow>[]>();
    for (const row of segments) {
      const mapped = mapAttendanceRow(row);
      const key = dayActorKey({
        date: mapped.date,
        technicianId: row.technicianId,
        userId: row.userId,
      });
      const list = byDay.get(key) ?? [];
      list.push(mapped);
      byDay.set(key, list);
    }

    const asOf = new Date();
    const data = pageKeys.map((k) => {
      const key = dayActorKey(k);
      const segs = byDay.get(key) ?? [];
      const morning = segs.find((s) => s.kind === "MORNING") ?? segs[0] ?? null;
      const last = segs[segs.length - 1] ?? null;
      const isOpen = segs.some((s) => s.isOpen);
      const totalHours = sumHoursFromIntervals(
        segs.map((s) => ({
          clockIn: new Date(s.clockIn),
          clockOut: s.clockOut ? new Date(s.clockOut) : null,
          isOpen: s.isOpen,
        })),
        { asOf: isOpen ? asOf : undefined },
      );
      const visits = segs.filter((s) => s.kind === "VISIT");
      return {
        id: key,
        date: morning?.date ?? (k.date instanceof Date
          ? k.date.toISOString().slice(0, 10)
          : String(k.date).slice(0, 10)),
        technician: morning?.technician ?? last?.technician ?? null,
        user: morning?.user ?? last?.user ?? null,
        branch: morning?.branch ?? last?.branch ?? null,
        branchId: morning?.branchId ?? last?.branchId ?? null,
        morningIn: morning?.clockIn ?? null,
        morningInLocation: morning?.clockInLocation ?? null,
        morningPlaceName: morning?.placeName ?? null,
        eveningOut: isOpen ? null : last?.clockOut ?? null,
        eveningOutLocation: isOpen ? null : last?.clockOutLocation ?? null,
        eveningPlaceName: isOpen ? null : last?.clockOutPlaceName ?? null,
        visitsCount: visits.length,
        segmentCount: segs.length,
        totalHours,
        isOpen,
        segments: segs.map((s) =>
          s.isOpen
            ? {
                ...s,
                hoursWorked: segmentHoursWorked(
                  new Date(s.clockIn),
                  s.clockOut ? new Date(s.clockOut) : null,
                  { isOpen: true, asOf },
                ),
              }
            : s,
        ),
      };
    });

    const closedForHours = await prisma.clockLog.findMany({
      where: { ...baseWhere, isOpen: false, clockOut: { not: null } },
      select: { clockIn: true, clockOut: true },
    });
    const totalHours = sumHoursFromIntervals(
      closedForHours.map((row) => ({
        clockIn: row.clockIn,
        clockOut: row.clockOut,
        isOpen: false,
      })),
    );

    const uniqueActors = new Set(
      allDayKeys.map((k) =>
        k.technicianId ? `t:${k.technicianId}` : `u:${k.userId}`,
      ),
    );

    return {
      data,
      meta: {
        total: totalDays,
        page,
        limit,
        totalPages: Math.ceil(totalDays / limit) || 1,
      },
      summary: {
        total: totalDays,
        open: openDayKeys.length,
        closed: Math.max(0, allDayKeys.length - openDayKeys.length),
        totalHours,
        uniqueTechnicians: uniqueActors.size,
      },
    };
  }

  async listForExport(query: AttendanceListQueryDtoType, actor: JWTPayload) {
    const where = await this.buildListWhere(query, actor);
    const total = await prisma.clockLog.count({ where });
    if (total > 5000) {
      throw new AppError(
        "Too many rows to export (max 5000). Narrow the date range or filters.",
        400,
      );
    }
    const rows = await prisma.clockLog.findMany({
      where,
      include: attendanceInclude,
      orderBy: [
        { date: "desc" },
        { technicianId: "asc" },
        { sequence: "asc" },
        { clockIn: "desc" },
      ],
      take: 5000,
    });
    return rows.map(mapAttendanceRow);
  }

  async exportToExcel(
    query: AttendanceListQueryDtoType,
    actor: JWTPayload,
  ): Promise<Buffer> {
    const rows = await this.listForExport(query, actor);
    const flat = rows.map((r) => this.flattenExportRow(r));
    const headers = [
      "Date",
      "Tech ID",
      "Technician",
      "City",
      "Branch",
      "Branch Code",
      "Kind",
      "Place",
      "Sequence",
      "Clock In",
      "Clock Out",
      "Hours",
      "Status",
      "In Location",
      "Out Location",
    ];

    const wb = new ExcelJS.Workbook();
    wb.creator = "Racca CRM";
    wb.created = new Date();
    const ws = wb.addWorksheet("Attendance", {
      properties: { tabColor: { argb: BRAND.primary } },
    });
    ws.columns = headers.map((h) => ({
      header: h,
      key: h,
      width: Math.max(12, h.length + 2),
    }));

    ws.mergeCells(1, 1, 1, headers.length);
    const title = ws.getCell("A1");
    title.value = `Attendance export · ${fmtDate(new Date())}`;
    title.font = {
      bold: true,
      size: 11,
      color: { argb: BRAND.headerFg },
      name: "Calibri",
    };
    title.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: BRAND.primary },
    };
    title.alignment = { vertical: "middle", indent: 1 };
    ws.getRow(1).height = 24;

    const headerRow = ws.getRow(2);
    headerRow.values = headers;
    headerRow.eachCell((c) => XL.applyHeader(c));
    headerRow.height = 22;

    if (!flat.length) {
      const empty = ws.addRow(
        Object.fromEntries(headers.map((h) => [h, h === "Date" ? "No rows" : ""])),
      );
      empty.eachCell((c) => XL.applyDataCell(c, false));
    } else {
      flat.forEach((row, i) => {
        const r = ws.addRow(headers.map((h) => row[h] ?? ""));
        r.eachCell((c) => XL.applyDataCell(c, i % 2 === 1));
        r.height = 18;
      });
    }

    const ab = await wb.xlsx.writeBuffer();
    return Buffer.from(ab);
  }

  async exportToCsv(
    query: AttendanceListQueryDtoType,
    actor: JWTPayload,
  ): Promise<string> {
    const rows = await this.listForExport(query, actor);
    const flat = rows.map((r) => this.flattenExportRow(r));
    const headers = [
      "Date",
      "Tech ID",
      "Technician",
      "City",
      "Branch",
      "Branch Code",
      "Kind",
      "Place",
      "Sequence",
      "Clock In",
      "Clock Out",
      "Hours",
      "Status",
      "In Location",
      "Out Location",
      "Clock In (ISO)",
      "Clock Out (ISO)",
    ];
    return buildCsv(headers, flat);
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

    return buildTemplateWorkbook({
      sheetName: "1_Fill_Attendance",
      guide: {
        title: "Racca CRM — Attendance bulk upload (fill this tab only)",
        lines: [
          "TABS: 1_Fill_Attendance = your rows · 2_Technicians = Employee IDs · 4_Read_Me = help.",
          "REQUIRED: techId · date (YYYY-MM-DD) · clockIn (HH:mm, India time).",
          "OPTIONAL: clockOut (HH:mm). Leave blank if still open.",
          "Replace EXAMPLE in the gray demo row with a real techId, or add new rows under it.",
          "One row = morning segment for that technician/day. Same techId+date again UPDATES the morning segment.",
          "Multi-visit segments are recorded from the technician Attendance app; bulk upload is morning/evening only.",
          "Times use India Standard Time (IST, +05:30). Example: 09:30 and 18:00.",
        ],
      },
      columns: [
        {
          key: "techId",
          header: "techId",
          required: true,
          width: 14,
          sample: "EXAMPLE",
          help: "Employee ID only (e.g. TECH-0001) — see tab 2_Technicians. Replace EXAMPLE.",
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
        const existing = await prisma.clockLog.findFirst({
          where: {
            technicianId: tech.id,
            date,
            kind: "MORNING",
          },
          select: { id: true },
          orderBy: { sequence: "asc" },
        });

        if (existing) {
          const row = await prisma.clockLog.update({
            where: { id: existing.id },
            data: {
              clockIn,
              clockOut,
              isOpen: clockOut == null,
              branchId,
              kind: "MORNING",
              sequence: 1,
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
              kind: "MORNING",
              sequence: 1,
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
