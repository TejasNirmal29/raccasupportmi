/** Prefer the primary contact; fall back for records entered by older forms. */
export function customerContactPhone(customer) {
  if (!customer) return "";
  if (!String(customer.pocPhone ?? "").trim() && customer.secondaryPocName) {
    return "";
  }
  return (
    String(customer.pocPhone ?? "").trim() ||
    String(customer.secondaryPocPhone ?? "").trim()
  );
}
