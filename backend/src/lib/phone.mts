/** Strip formatting; return digit string suitable for phone contains search. */
export function phoneDigitsForSearch(raw: string): string | null {
  let digits = String(raw || "").replace(/\D/g, "");
  if (!digits) return null;
  if (digits.startsWith("91") && digits.length >= 12) digits = digits.slice(-10);
  else if (digits.startsWith("0") && digits.length === 11) digits = digits.slice(1);
  return digits.length >= 4 ? digits : null;
}
