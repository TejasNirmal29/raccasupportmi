import dayjs from "dayjs";

export const WARRANTY_STATUS_COLORS = {
  ACTIVE: "green",
  EXPIRED: "orange",
  VOID: "red",
};

export const WARRANTY_STATUS_OPTIONS = [
  { value: "ACTIVE", label: "Active" },
  { value: "EXPIRED", label: "Expired" },
  { value: "VOID", label: "Void" },
];

/** Human-readable expiry hint from expiresAt. */
export function warrantyExpiryHint(expiresAt, status) {
  if (!expiresAt) return null;
  if (status === "VOID") return "Voided";
  const end = dayjs(expiresAt).startOf("day");
  const today = dayjs().startOf("day");
  const days = end.diff(today, "day");
  if (days < 0) return `Expired ${Math.abs(days)} day${Math.abs(days) === 1 ? "" : "s"} ago`;
  if (days === 0) return "Expires today";
  if (days <= 30) return `Expires in ${days} day${days === 1 ? "" : "s"}`;
  return null;
}

/** Compute expiry date from start + period (years/months). */
export function computeWarrantyExpiry(startDate, periodYears = 0, periodMonths = 0) {
  if (!startDate) return null;
  const start = dayjs(startDate);
  if (!start.isValid()) return null;
  return start
    .add(Number(periodYears) || 0, "year")
    .add(Number(periodMonths) || 0, "month");
}
