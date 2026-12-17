// src/modules/attendance/dto.mts
import { z } from "zod";

export const ClockLocationDto = z.object({
  latitude: z.coerce.number().min(-90).max(90),
  longitude: z.coerce.number().min(-180).max(180),
  accuracy: z.coerce.number().min(0).max(50_000).optional().nullable(),
});
export type ClockLocationDtoType = z.infer<typeof ClockLocationDto>;

export const MorningClockInDto = z.object({
  location: ClockLocationDto.optional(),
  manualLocation: z.boolean().optional(),
  placeName: z.string().trim().min(1).max(120),
});
export type MorningClockInDtoType = z.infer<typeof MorningClockInDto>;

export const VisitClockInDto = z.object({
  placeName: z.string().trim().min(1).max(120),
  location: ClockLocationDto.optional(),
  manualLocation: z.boolean().optional(),
  internalNote: z
    .string()
    .trim()
    .max(2000)
    .transform((v) => (v.length === 0 ? null : v))
    .optional()
    .nullable(),
});
export type VisitClockInDtoType = z.infer<typeof VisitClockInDto>;

export const EveningClockOutDto = z.object({
  location: ClockLocationDto.optional(),
  manualLocation: z.boolean().optional(),
  placeName: z.string().trim().min(1).max(120),
});
export type EveningClockOutDtoType = z.infer<typeof EveningClockOutDto>;

export const MyAttendanceHistoryQueryDto = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(14),
});
export type MyAttendanceHistoryQueryDtoType = z.infer<
  typeof MyAttendanceHistoryQueryDto
>;

const HH_MM = /^([01]\d|2[0-3]):[0-5]\d$/;

export const UpdateAttendanceSettingsDto = z.object({
  autoClockOutEnabled: z.boolean().optional(),
  autoClockOutTime: z
    .string()
    .trim()
    .regex(HH_MM, "Use 24-hour HH:mm (e.g. 18:00)")
    .optional(),
});
export type UpdateAttendanceSettingsDtoType = z.infer<
  typeof UpdateAttendanceSettingsDto
>;
