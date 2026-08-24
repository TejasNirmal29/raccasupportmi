export const TERMS_CATEGORY_KEYS = [
  "GENERAL",
  "IT",
  "ELV",
  "NETWORKING",
  "SOFTWARE",
] as const;

export type TermsCategoryKey = (typeof TERMS_CATEGORY_KEYS)[number];

export const TERMS_PRESET_KEYS = [
  "IT",
  "ELV",
  "NETWORKING",
  "SOFTWARE",
] as const;

export type TermsPresetKey = (typeof TERMS_PRESET_KEYS)[number];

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
};

export function isTermsCategoryKey(value: unknown): value is TermsCategoryKey {
  return (
    typeof value === "string" &&
    (TERMS_CATEGORY_KEYS as readonly string[]).includes(value)
  );
}

export function normalizeTermsPresets(
  stored: unknown,
): Record<TermsPresetKey, string> {
  const base = { ...DEFAULT_TERMS_PRESETS };
  if (!stored || typeof stored !== "object") return base;
  const row = stored as Record<string, unknown>;
  for (const key of TERMS_PRESET_KEYS) {
    const value = row[key];
    if (typeof value === "string" && value.trim()) {
      base[key] = value.trim();
    }
  }
  return base;
}

export function resolveTermsForCategory(
  category: string | null | undefined,
  defaultTerms: string | null | undefined,
  presets: Record<TermsPresetKey, string>,
): string {
  const key = isTermsCategoryKey(category) ? category : "GENERAL";
  if (key === "GENERAL") {
    return (defaultTerms?.trim() || "").trim();
  }
  return (presets[key]?.trim() || defaultTerms?.trim() || "").trim();
}
