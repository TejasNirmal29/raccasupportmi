/**
 * Resolve purchase order PDF terms:
 * - Explicit non-blank PO terms always win.
 * - Legacy POs (`termsCategory == null`) with blank/null terms fall back to the
 *   previous quotation default terms to preserve historical PDF output.
 * - POs with an explicit `termsCategory` retain intentionally blank terms.
 */
export function selectPurchaseOrderPdfTerms(
  terms: string | null | undefined,
  termsCategory?: string | null,
  legacyDefaultTerms?: string | null,
): string {
  const explicit = terms?.trim();
  if (explicit) return explicit;
  if (termsCategory === null) {
    return legacyDefaultTerms?.trim() || "";
  }
  return "";
}

/**
 * Resolve `termsCategory` during a purchase order update:
 * - Categorized POs cannot be reverted to legacy (`null`).
 * - Legacy POs (`existingTermsCategory == null`) remain `null` unless a category
 *   is selected or existing non-blank terms are explicitly cleared to `null`.
 */
export function resolvePurchaseOrderTermsCategoryUpdate(
  existingTermsCategory: string | null | undefined,
  existingTerms: string | null | undefined,
  dtoTermsCategory: string | null | undefined,
  dtoTerms: string | null | undefined,
): string | null {
  if (existingTermsCategory != null) {
    return dtoTermsCategory ?? existingTermsCategory;
  }
  if (dtoTermsCategory != null) {
    return dtoTermsCategory;
  }
  if (dtoTerms === null && existingTerms?.trim()) {
    return "GENERAL";
  }
  return null;
}
