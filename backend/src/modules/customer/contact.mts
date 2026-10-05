/** Prefer the primary contact; fall back for records entered by older forms. */
export function customerContactPhone(customer: {
  secondaryPocName?: string | null;
  secondaryPocPhone?: string | null;
  pocPhone?: string | null;
} | null | undefined): string | null {
  if (!customer) return null;
  const primary = customer.pocPhone?.trim();
  if (primary) return primary;
  if (customer.secondaryPocName?.trim()) return null;
  const legacyOrSecondary = customer.secondaryPocPhone?.trim();
  return legacyOrSecondary || null;
}
