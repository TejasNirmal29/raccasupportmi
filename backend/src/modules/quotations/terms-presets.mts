export type TermsPresetKey = string;

const isPresetKey = (value: string) =>
  value !== "GENERAL" && /^[A-Z][A-Z0-9_]{0,39}$/.test(value);

export const DEFAULT_TERMS_PRESETS: Record<TermsPresetKey, string> = {
  IT: `Terms of Sale — IT

(1) Pricing is valid until the expiry date shown on this quote unless otherwise stated.
(2) GST is applicable as per government regulations.
(3) Hardware delivery is subject to stock availability and lead times confirmed at order.
(4) Payment terms are as agreed between the parties.
(5) Manufacturer warranty applies unless a separate AMC / support agreement is signed.
(6) Configuration, licensing, and activation credentials (if any) will be shared after payment clearance.
(7) Title and risk pass to the buyer upon delivery to the agreed ship-to address.`,

  ELV: `Terms of Sale — ELV

(1) Pricing is valid until the expiry date shown on this quote unless otherwise stated.
(2) GST is applicable as per government regulations.
(3) Site readiness (power, civil works, access, and mounting surfaces) is the customer's responsibility unless included in scope.
(4) Cabling routes and device locations are subject to joint site survey confirmation.
(5) Payment terms are as agreed between the parties.
(6) Warranty covers supplied equipment as per manufacturer policy; installation workmanship warranty as stated in the quote.
(7) Extra materials, rework due to site changes, or out-of-scope civil work will be charged separately.`,

  NETWORKING: `Terms of Sale — Networking

(1) Pricing is valid until the expiry date shown on this quote unless otherwise stated.
(2) GST is applicable as per government regulations.
(3) Network design assumptions are based on information provided; changes may revise BOM and price.
(4) Structured cabling / rack / UPS readiness (if not in scope) must be available before installation.
(5) Payment terms are as agreed between the parties.
(6) Active equipment warranty is as per OEM; configuration backup remains the customer's responsibility after handover.
(7) Throughput and coverage depend on site conditions, interference, and licensed spectrum where applicable.`,

  SOFTWARE: `Terms of Sale — Software

(1) Pricing is valid until the expiry date shown on this quote unless otherwise stated.
(2) GST is applicable as per government regulations.
(3) License counts, modules, and subscription terms are as listed in this quote.
(4) Payment terms are as agreed between the parties; licenses are activated after payment clearance.
(5) Support / AMC (if included) applies only for the stated period and scope.
(6) Customer must provide required access, environments, and stakeholder availability for implementation.
(7) Unauthorized copying, redistribution, or use beyond licensed seats is prohibited.`,
  PROFORMA_INVOICE: `Terms of Sale — Proforma Invoice

(1) Pricing is valid until the expiry date shown on this proforma invoice unless otherwise stated.
(2) GST is applicable as per government regulations.
(3) Delivery is subject to product availability and agreed shipping terms.
(4) Payment terms are as agreed between the parties.
(5) Warranty and support are as per manufacturer / supplier policy.`,
};

export function isTermsCategoryKey(value: unknown): value is string {
  return typeof value === "string" &&
    (value === "GENERAL" || /^[A-Z][A-Z0-9_]{0,39}$/.test(value));
}

export function normalizeTermsPresets(
  stored: unknown,
): Record<string, string> {
  const base: Record<string, string> = { ...DEFAULT_TERMS_PRESETS };
  if (!stored || typeof stored !== "object") return base;
  const row = stored as Record<string, unknown>;
  for (const [key, value] of Object.entries(row)) {
    if (isPresetKey(key) && typeof value === "string" && value.trim()) {
      base[key] = value.trim().slice(0, 8000);
    }
  }
  return base;
}

export function resolveTermsForCategory(
  category: string | null | undefined,
  defaultTerms: string | null | undefined,
  presets: Record<string, string>,
): string {
  const key = isTermsCategoryKey(category) ? category : "GENERAL";
  if (key === "GENERAL") {
    return (defaultTerms?.trim() || "").trim();
  }
  return (presets[key]?.trim() || defaultTerms?.trim() || "").trim();
}
