import { z } from "zod";

export const AttendanceListQueryDto = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(25),
  branchId: z.string().trim().optional(),
  dateFrom: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
  dateTo: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
  search: z.string().trim().optional(),
  technicianId: z.string().cuid().optional(),
  memberType: z.enum(["TECHNICIAN", "SUPER_ADMIN"]).optional(),
  memberId: z.string().cuid().optional(),
  /** open = still clocked in; closed = clocked out; leave = approved leave day */
  status: z.enum(["open", "closed", "leave"]).optional(),
});

export type AttendanceListQueryDtoType = z.infer<typeof AttendanceListQueryDto>;

export const AttendanceTeamOptionsQueryDto = z.object({
  branchId: z.string().trim().optional(),
});

export type AttendanceTeamOptionsQueryDtoType = z.infer<
  typeof AttendanceTeamOptionsQueryDto
>;

export const AttendanceIdParamDto = z.object({
  id: z.string().cuid("Invalid attendance id"),
});
export type AttendanceIdParamDtoType = z.infer<typeof AttendanceIdParamDto>;

/** ISO datetime strings; null clockOut reopens the session. */
export const UpdateAttendanceDto = z
  .object({
    clockIn: z.string().min(1, "Clock-in is required"),
    clockOut: z.string().nullable().optional(),
  })
  .superRefine((val, ctx) => {
    const clockIn = new Date(val.clockIn);
    if (Number.isNaN(clockIn.getTime())) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Invalid clock-in time",
        path: ["clockIn"],
      });
      return;
    }
    if (val.clockOut != null && val.clockOut !== "") {
      const clockOut = new Date(val.clockOut);
      if (Number.isNaN(clockOut.getTime())) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "Invalid clock-out time",
          path: ["clockOut"],
        });
        return;
      }
      if (clockOut.getTime() < clockIn.getTime()) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "Clock-out must be after clock-in",
          path: ["clockOut"],
        });
      }
    }
  });

export type UpdateAttendanceDtoType = z.infer<typeof UpdateAttendanceDto>;

/** Spreadsheet row aliases for bulk attendance import. */
export const ATTENDANCE_SHEET_ALIASES: Record<string, string> = {
  techid: "techId",
  employeeid: "techId",
  technicianid: "techId",
  empid: "techId",
  date: "date",
  attendancedate: "date",
  clockin: "clockIn",
  clockintime: "clockIn",
  intimetime: "clockIn",
  in: "clockIn",
  clockout: "clockOut",
  clockouttime: "clockOut",
  out: "clockOut",
};

export interface BulkAttendanceRowError {
  index: number;
  /** 1-based Excel row number when available. */
  excelRow?: number;
  techId: string | null;
  errors: string[];
}

export interface BulkAttendanceCreateResult {
  totalSubmitted: number;
  totalCreated: number;
  totalUpdated: number;
  totalFailed: number;
  created: Array<{ id: string; techId: string; date: string }>;
  updated: Array<{ id: string; techId: string; date: string }>;
  failed: BulkAttendanceRowError[];
}
