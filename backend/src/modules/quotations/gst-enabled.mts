/** Settings flag for optional GST (default true). */
export function isGstEnabled(
  settings: Record<string, unknown> | null | undefined,
): boolean {
  if (!settings) return true;
  return settings.gstEnabled !== false && settings.gstEnabled !== "false";
}

/**
 * DRAFT quotes follow live QuotationSettings so export/PDF reflect the
 * current GST toggle without requiring a re-save. Sent/accepted quotes
 * keep the per-quote snapshot.
 */
export function isGstEnabledForQuote(
  quotation:
    | { gstEnabled?: boolean | null; status?: string | null }
    | null
    | undefined,
  settings?: Record<string, unknown> | null,
): boolean {
  if (quotation?.status === "DRAFT") {
    return isGstEnabled(settings);
  }
  if (quotation && typeof quotation.gstEnabled === "boolean") {
    return quotation.gstEnabled;
  }
  return isGstEnabled(settings);
}
