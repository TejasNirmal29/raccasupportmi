/** India Standard Time helpers for calendar dates and wall-clock times. */

const IST_TIME_ZONE = "Asia/Kolkata";

/**
 * Today's calendar date in IST as UTC midnight Date
 * (matches Prisma `@db.Date` / ClockLog convention).
 */
export function istTodayUtcMidnight(now = new Date()): Date {
  return utcMidnightFromYmd(istYmd(now));
}

/** Format a Date as YYYY-MM-DD in Asia/Kolkata. */
export function istYmd(date: Date): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: IST_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

/** Format a Date as HH:mm in Asia/Kolkata. */
export function istHm(date: Date): string {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: IST_TIME_ZONE,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(date);
  const hour = parts.find((p) => p.type === "hour")?.value ?? "00";
  const minute = parts.find((p) => p.type === "minute")?.value ?? "00";
  return `${hour.padStart(2, "0")}:${minute.padStart(2, "0")}`;
}

/** Calendar year in IST (for Excel serial / epoch detection). */
export function istYear(date: Date): number {
  return Number(
    new Intl.DateTimeFormat("en-US", {
      timeZone: IST_TIME_ZONE,
      year: "numeric",
    }).format(date),
  );
}

/** Parse YYYY-MM-DD into a UTC-midnight Date for `@db.Date` fields. */
function utcMidnightFromYmd(ymd: string): Date {
  return new Date(`${ymd}T00:00:00.000Z`);
}

export function ymdFromDateOnly(date: Date | string): string {
  if (typeof date === "string") return date.slice(0, 10);
  return date.toISOString().slice(0, 10);
}

/** Combine YYYY-MM-DD + HH:mm as an instant in Asia/Kolkata. */
export function combineIstDateTime(ymd: string, hm: string): Date | null {
  const day = String(ymd || "").slice(0, 10);
  const match = String(hm || "")
    .trim()
    .match(/^(\d{1,2}):(\d{2})$/);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || !match) return null;
  const hh = match[1]!.padStart(2, "0");
  const mm = match[2]!;
  const instant = new Date(`${day}T${hh}:${mm}:00+05:30`);
  return Number.isNaN(instant.getTime()) ? null : instant;
}

export function addCalendarDaysYmd(ymd: string, days: number): string {
  const base = utcMidnightFromYmd(ymd.slice(0, 10));
  if (Number.isNaN(base.getTime())) return ymd;
  base.setUTCDate(base.getUTCDate() + days);
  return base.toISOString().slice(0, 10);
}
