/** Strip formatting; return digit string suitable for phone contains search. */
export function phoneDigitsForSearch(raw: string): string | null {
  let digits = String(raw || "").replace(/\D/g, "");
  if (!digits) return null;
  if (digits.startsWith("91") && digits.length >= 12) digits = digits.slice(-10);
  else if (digits.startsWith("0") && digits.length === 11) digits = digits.slice(1);
  return digits.length >= 4 ? digits : null;
}

/** Digits only from any phone input. */
export function phoneDigits(raw: string): string {
  return String(raw || "").replace(/\D/g, "");
}

/**
 * Normalize contact phone for storage (E.164-friendly).
 * Keeps a leading "+" when present; strips spaces, dashes, and parentheses.
 */
export function normalizeContactPhone(raw: string): string {
  const trimmed = String(raw || "").trim();
  if (!trimmed) return "";
  const hasPlus = trimmed.startsWith("+");
  const digits = phoneDigits(trimmed);
  if (!digits) return "";
  return hasPlus ? `+${digits}` : digits;
}

/** ITU E.164: 7–15 digits after stripping non-digits. */
export function isValidContactPhone(raw: string): boolean {
  const digits = phoneDigits(raw);
  return digits.length >= 7 && digits.length <= 15;
}
