/** Exact attendance duration helpers (milliseconds → hours). */

export function durationMs(clockIn: Date, clockOut: Date): number {
  return Math.max(0, clockOut.getTime() - clockIn.getTime());
}

/** Convert ms to hours, rounded once to `decimals` (default 2). */
export function msToHours(ms: number, decimals = 2): number {
  if (!Number.isFinite(ms) || ms <= 0) return 0;
  const factor = 10 ** decimals;
  return Math.round((ms / 3_600_000) * factor) / factor;
}

export function hoursBetween(
  clockIn: Date,
  clockOut: Date,
  decimals = 2,
): number {
  return msToHours(durationMs(clockIn, clockOut), decimals);
}

/**
 * Hours for a segment. Closed segments use clockOut; open segments use `asOf`
 * (typically `new Date()`) so live elapsed time stays exact.
 */
export function segmentHoursWorked(
  clockIn: Date,
  clockOut: Date | null | undefined,
  opts?: { isOpen?: boolean; asOf?: Date },
): number | null {
  const end =
    clockOut ??
    (opts?.isOpen && opts.asOf ? opts.asOf : null);
  if (!end) return null;
  if (end.getTime() < clockIn.getTime()) return 0;
  return hoursBetween(clockIn, end);
}

/** Sum raw segment durations, then round once (avoids per-row rounding drift). */
export function sumHoursFromIntervals(
  intervals: Array<{ clockIn: Date; clockOut: Date | null; isOpen?: boolean }>,
  opts?: { asOf?: Date; decimals?: number },
): number {
  const asOf = opts?.asOf;
  const decimals = opts?.decimals ?? 2;
  let ms = 0;
  for (const row of intervals) {
    const end =
      row.clockOut ??
      (row.isOpen && asOf ? asOf : null);
    if (!end) continue;
    ms += durationMs(row.clockIn, end);
  }
  return msToHours(ms, decimals);
}
