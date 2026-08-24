// src/modules/leave/dto.mts

import { z } from "zod";
import { LeaveStatus, LeaveType } from "@prisma/client.ts";

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .nullable()
    .transform((v) => (v === "" ? null : v));

export const CreateLeaveRequestDto = z
  .object({
    userId: z.string().cuid("Invalid user ID").optional(),
    technicianId: z.string().cuid("Invalid technician ID").optional(),
    branchId: z.string().min(1).optional().nullable(),
    leaveType: z.nativeEnum(LeaveType).default(LeaveType.CASUAL),
    startDate: z.coerce.date(),
    endDate: z.coerce.date(),
    days: z.coerce.number().min(0.5).max(365).optional(),
    reason: optionalText(2000),
  })
  .refine((d) => d.endDate >= d.startDate, {
    message: "End date must be on or after start date",
    path: ["endDate"],
  })
  .refine((d) => !(d.userId && d.technicianId), {
    message: "Provide only one of userId or technicianId",
    path: ["userId"],
  });
export type CreateLeaveRequestDtoType = z.infer<typeof CreateLeaveRequestDto>;

export const ReviewLeaveDto = z.object({
  reviewNotes: optionalText(2000),
});
export type ReviewLeaveDtoType = z.infer<typeof ReviewLeaveDto>;

const ymd = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD");

export const LeaveListQueryDto = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(25),
  status: z.nativeEnum(LeaveStatus).optional(),
  leaveType: z.nativeEnum(LeaveType).optional(),
  userId: z.string().cuid().optional(),
  technicianId: z.string().cuid().optional(),
  branchId: z.string().min(1).optional(),
  search: z.string().trim().optional(),
  dateFrom: ymd.optional(),
  dateTo: ymd.optional(),
});
export type LeaveListQueryDtoType = z.infer<typeof LeaveListQueryDto>;

export const IdParamDto = z.object({ id: z.string().cuid("Invalid ID") });
export type IdParamDtoType = z.infer<typeof IdParamDto>;
