/** Primary display phone — prefers secondary (new UI) then legacy pocPhone. */
export function customerContactPhone(customer) {
  if (!customer) return "";
  return (
    String(customer.secondaryPocPhone ?? "").trim() ||
    String(customer.pocPhone ?? "").trim()
  );
}
