// src/modules/reports/reports.dto.mts
import { z } from "zod";
import {
  startOfDay, endOfDay, subDays,
  startOfWeek, endOfWeek,
  startOfMonth, endOfMonth,
} from "date-fns";

// ─── Preset resolver ──────────────────────────────────────────────────────────

export function resolvePreset(preset: string): { from: Date; to: Date } {
  const now = new Date();
  switch (preset) {
    case "today":        return { from: startOfDay(now), to: endOfDay(now) };
    case "yesterday":    { const d = subDays(now, 1); return { from: startOfDay(d), to: endOfDay(d) }; }
    case "this_week":    return { from: startOfWeek(now, { weekStartsOn: 1 }), to: endOfWeek(now, { weekStartsOn: 1 }) };
    case "last_week":    { const d = subDays(now, 7); return { from: startOfWeek(d, { weekStartsOn: 1 }), to: endOfWeek(d, { weekStartsOn: 1 }) }; }
    case "this_month":   return { from: startOfMonth(now), to: endOfMonth(now) };
    case "last_month":   { const d = subDays(startOfMonth(now), 1); return { from: startOfMonth(d), to: endOfMonth(d) }; }
    default:             return { from: startOfDay(now), to: endOfDay(now) };
  }
}

// ─── Shared Zod helpers ───────────────────────────────────────────────────────

const isoDate = z.string().datetime({ offset: true }).transform((v) => new Date(v)).optional();

const positiveInt = (def: number, max = 100) =>
  z.string().optional()
    .transform((v) => (v !== undefined ? parseInt(v, 10) : def))
    .pipe(z.number().int().positive().max(max));

export const PresetEnum = z.enum(["today","yesterday","this_week","last_week","this_month","last_month"]).optional();

// ─── Tech Report Query ────────────────────────────────────────────────────────

export const TechReportQueryDto = z.object({
  preset:       PresetEnum,
  from:         isoDate,
  to:           isoDate,
  technicianId: z.string().cuid().optional(),
  city:         z.string().min(1).max(100).optional(),
  search:       z.string().min(1).max(100).optional(),
  page:         positiveInt(1),
  limit:        positiveInt(20),
}).refine((d) => !(d.from && d.to && d.from > d.to), { message: "'from' must be before 'to'", path: ["from"] });

export type TechReportQueryDtoType = z.infer<typeof TechReportQueryDto>;

// ─── Overview Query ───────────────────────────────────────────────────────────

export const OverviewQueryDto = z.object({
  preset: PresetEnum,
  from:   isoDate,
  to:     isoDate,
}).refine((d) => !(d.from && d.to && d.from > d.to), { message: "'from' must be before 'to'", path: ["from"] });

export type OverviewQueryDtoType = z.infer<typeof OverviewQueryDto>;

// ─── Customer Report Query ────────────────────────────────────────────────────

export const CustomerReportQueryDto = z.object({
  preset:      PresetEnum,
  from:        isoDate,
  to:          isoDate,
  customerId:  z.string().cuid().optional(),
  city:        z.string().min(1).max(100).optional(),
  search:      z.string().min(1).max(100).optional(),
  categoryId:  z.string().cuid().optional(),
  page:        positiveInt(1),
  limit:       positiveInt(20),
}).refine((d) => !(d.from && d.to && d.from > d.to), { message: "'from' must be before 'to'", path: ["from"] });

export type CustomerReportQueryDtoType = z.infer<typeof CustomerReportQueryDto>;
