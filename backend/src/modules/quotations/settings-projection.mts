/** Strip PO-only fields before returning quotation settings over HTTP. */
export function toPublicQuotationSettings<
  T extends { poDefaultTerms?: unknown; poTermsPresets?: unknown },
>(settings: T): Omit<T, "poDefaultTerms" | "poTermsPresets"> {
  const {
    poDefaultTerms: _poDefaultTerms,
    poTermsPresets: _poTermsPresets,
    ...publicSettings
  } = settings;
  return publicSettings;
}
