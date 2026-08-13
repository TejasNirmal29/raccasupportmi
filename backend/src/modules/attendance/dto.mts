// src/modules/attendance/dto.mts
import { z } from "zod";

export const ClockLocationDto = z.object({
  latitude: z.coerce.number().min(-90).max(90),
  longitude: z.coerce.number().min(-180).max(180),
  accuracy: z.coerce.number().min(0).max(50_000).optional().nullable(),
});
export type ClockLocationDtoType = z.infer<typeof ClockLocationDto>;

export const MorningClockInDto = z.object({
  location: ClockLocationDto,
  placeName: z.string().trim().min(1).max(120),
});
export type MorningClockInDtoType = z.infer<typeof MorningClockInDto>;

export const VisitClockInDto = z.object({
  placeName: z.string().trim().min(1).max(120),
  location: ClockLocationDto,
});
export type VisitClockInDtoType = z.infer<typeof VisitClockInDto>;

export const EveningClockOutDto = z.object({
  location: ClockLocationDto,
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
