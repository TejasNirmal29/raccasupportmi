/**
 * Calendar-day helpers for quotation validity / auto-expiry.
 * Quotation.validUntil is @db.Date (date-only). A quote remains valid through
 * the entire calendar day of validUntil and expires starting the next day.
 */

import { QuotationStatus } from "@prisma/client.ts";

/** UTC midnight for the calendar day of `d`. */
export function startOfUtcDay(d: Date): Date {
  return new Date(
    Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()),
  );
}

/** Add whole calendar days to a UTC date (preserves midnight). */
export function addUtcDays(d: Date, days: number): Date {
  const base = startOfUtcDay(d);
  return new Date(base.getTime() + days * 86_400_000);
}

/**
 * True when the quote's last valid calendar day is strictly before `asOf`'s
 * calendar day (UTC). Still valid on validUntil day even after local midnight.
 */
export function isPastValidityDate(
  validUntil: Date,
  asOf: Date = new Date(),
): boolean {
  return startOfUtcDay(validUntil).getTime() < startOfUtcDay(asOf).getTime();
}

/**
 * EXPIRED + a still-current validUntil is inconsistent — revive on save.
 */
export function shouldAutoReviveExpired(
  status: QuotationStatus,
  nextValidUntil: Date,
  asOf: Date = new Date(),
): boolean {
  return (
    status === QuotationStatus.EXPIRED &&
    !isPastValidityDate(nextValidUntil, asOf)
  );
}

/**
 * Prefer the status that led into EXPIRED (almost always SENT from the cron).
 * Fall back to SENT if the quote was ever sent, else DRAFT.
 */
export function pickExpiredReviveStatus(input: {
  lastFromStatusBeforeExpire?: QuotationStatus | null;
  sentAt?: Date | null;
}): QuotationStatus.DRAFT | QuotationStatus.SENT {
  const from = input.lastFromStatusBeforeExpire;
  if (from === QuotationStatus.SENT) return QuotationStatus.SENT;
  if (from === QuotationStatus.DRAFT) return QuotationStatus.DRAFT;
  if (input.sentAt) return QuotationStatus.SENT;
  return QuotationStatus.DRAFT;
}

/**
 * Prisma filter: expire when validUntil date is before today's UTC date
 * (i.e. last valid day has ended).
 */
export function expiredBeforeDateFilter(asOf: Date = new Date()): Date {
  return startOfUtcDay(asOf);
}
