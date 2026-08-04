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
  /** open = still clocked in; closed = clocked out */
  status: z.enum(["open", "closed"]).optional(),
});

export type AttendanceListQueryDtoType = z.infer<typeof AttendanceListQueryDto>;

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
