/** Settings flag for optional GST (default true). */
export function isGstEnabled(
  settings: Record<string, unknown> | null | undefined,
): boolean {
  if (!settings) return true;
  return settings.gstEnabled !== false && settings.gstEnabled !== "false";
}

/**
 * Prefer per-quote GST snapshot; DRAFT follows live settings so prep matches the toggle.
 * Non-draft keeps the snapshot so history is not rewritten when settings change.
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
