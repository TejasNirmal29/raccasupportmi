/** Primary display phone — prefers secondary (new UI) then legacy pocPhone. */
export function customerContactPhone(customer: {
  secondaryPocPhone?: string | null;
  pocPhone?: string | null;
} | null | undefined): string | null {
  if (!customer) return null;
  const secondary = customer.secondaryPocPhone?.trim();
  if (secondary) return secondary;
  const primary = customer.pocPhone?.trim();
  return primary || null;
}
