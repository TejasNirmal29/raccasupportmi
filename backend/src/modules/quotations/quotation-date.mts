/**
 * Quotation calendar dates — always DD/MM/YYYY for display and API payloads.
 * DB stores Date (@db.Date); parse/format use UTC date parts to avoid TZ shifts.
 */

const DMY_RE = /^(\d{2})\/(\d{2})\/(\d{4})$/;
const YMD_RE = /^(\d{4})-(\d{2})-(\d{2})/;

function assertValidParts(day: number, month: number, year: number): void {
  if (month < 1 || month > 12 || day < 1 || day > 31) {
    throw new Error("Invalid date");
  }
  const dt = new Date(Date.UTC(year, month - 1, day));
  if (
    dt.getUTCFullYear() !== year ||
    dt.getUTCMonth() !== month - 1 ||
    dt.getUTCDate() !== day
  ) {
    throw new Error("Invalid date");
  }
}

/** Parse API/input date into a UTC midnight Date for Prisma @db.Date. */
export function parseQuotationDate(value: unknown): Date {
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return new Date(
      Date.UTC(value.getUTCFullYear(), value.getUTCMonth(), value.getUTCDate()),
    );
  }

  if (typeof value === "number" && Number.isFinite(value)) {
    const d = new Date(value);
    return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  }

  if (typeof value !== "string") {
    throw new Error("Invalid date");
  }

  const s = value.trim();
  const dmy = DMY_RE.exec(s);
  if (dmy) {
    const day = Number(dmy[1]);
    const month = Number(dmy[2]);
    const year = Number(dmy[3]);
    assertValidParts(day, month, year);
    return new Date(Date.UTC(year, month - 1, day));
  }

  const ymd = YMD_RE.exec(s);
  if (ymd) {
    const year = Number(ymd[1]);
    const month = Number(ymd[2]);
    const day = Number(ymd[3]);
    assertValidParts(day, month, year);
    return new Date(Date.UTC(year, month - 1, day));
  }

  const d = new Date(s);
  if (Number.isNaN(d.getTime())) {
    throw new Error("Invalid date");
  }
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
}

/** Display / API string: DD/MM/YYYY */
export function formatQuotationDate(date: Date | string): string {
  if (typeof date === "string") {
    const trimmed = date.trim();
    if (DMY_RE.test(trimmed)) return trimmed;
    const ymd = YMD_RE.exec(trimmed);
    if (ymd) return `${ymd[3]}/${ymd[2]}/${ymd[1]}`;
  }

  const d = parseQuotationDate(date);
  const day = String(d.getUTCDate()).padStart(2, "0");
  const month = String(d.getUTCMonth() + 1).padStart(2, "0");
  const year = d.getUTCFullYear();
  return `${day}/${month}/${year}`;
}

/** Filename-safe date (no slashes): DD-MM-YYYY */
export function formatQuotationDateFile(date: Date | string): string {
  return formatQuotationDate(date).replace(/\//g, "-");
}
