/**
 * Derive a safe cross-platform `.pdf` filename from a quotation's saved subject,
 * falling back to `fallbackFilename` when the subject is empty or sanitizes to blank.
 */
export function buildQuotationSubjectPdfFilename(
  subject,
  fallbackFilename,
  documentType = "PROFORMA_INVOICE",
) {
  if (!subject) return fallbackFilename;
  const sanitized = String(subject)
    .replace(/[\u0000-\u001F\u007F]/g, " ")
    .replace(/[/\\:*?"<>|]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/\.pdf$/i, "")
    .replace(/[. ]+$/g, "")
    .slice(0, 120)
    .replace(/[. ]+$/g, "");
  if (!sanitized) return fallbackFilename;
  const suffix =
    documentType === "QUOTATION" ? "Quotation" : "Proforma Invoice";
  return `${sanitized} - ${suffix}.pdf`;
}
