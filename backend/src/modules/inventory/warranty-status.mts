// src/modules/inventory/warranty-status.mts
//
// Self-contained warranty-date helpers for the inventory module.
// Racca does not have a shared `@/lib/warranty.mts` (unlike CRMMI), so these
// small utilities live here instead of being imported from a shared lib.

export type DerivedWarrantyStatus = "NONE" | "ACTIVE" | "EXPIRING" | "EXPIRED";

const EXPIRING_SOON_DAYS = 30;

function startOfUtcDay(date: Date): Date {
  return new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()),
  );
}

export function addMonthsToDate(date: Date, months: number): Date {
  const result = new Date(date);
  result.setUTCMonth(result.getUTCMonth() + months);
  return result;
}

/** Derives a display status for a serial's sale-time warranty snapshot. */
export function deriveWarrantyStatus(
  warrantyStart: Date | string | null | undefined,
  warrantyEnd: Date | string | null | undefined,
  now: Date = new Date(),
): DerivedWarrantyStatus {
  if (!warrantyStart && !warrantyEnd) return "NONE";

  const today = startOfUtcDay(now);
  const end = warrantyEnd ? startOfUtcDay(new Date(warrantyEnd)) : null;
  const start = warrantyStart ? startOfUtcDay(new Date(warrantyStart)) : null;

  if (end && today > end) return "EXPIRED";
  if (start && today < start) return "NONE";
  if (end) {
    const daysLeft = (end.getTime() - today.getTime()) / 86_400_000;
    if (daysLeft >= 0 && daysLeft <= EXPIRING_SOON_DAYS) return "EXPIRING";
    return "ACTIVE";
  }
  if (start) return "ACTIVE";
  return "NONE";
}

export function computeWarrantyEnd(
  warrantyStart: Date,
  warrantyMonths: number,
): Date {
  return addMonthsToDate(startOfUtcDay(warrantyStart), warrantyMonths);
}
