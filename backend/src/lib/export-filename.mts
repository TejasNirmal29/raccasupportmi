/** Sanitize a string for use in Content-Disposition filenames */
export function sanitizeExportFilename(name: string): string {
  return name
    .replace(/[/\\:*?"<>|]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 120);
}

/** Format date as DD-MM-YYYY for export filenames (slashes are unsafe in paths) */
export function formatExportDate(date: Date | string): string {
  const d = new Date(date);
  const day = String(d.getUTCDate()).padStart(2, "0");
  const month = String(d.getUTCMonth() + 1).padStart(2, "0");
  const year = d.getUTCFullYear();
  return `${day}-${month}-${year}`;
}

/** e.g. "PO ABC Distributors 04-08-2026.pdf" */
export function purchaseOrderPdfFilename(
  vendorName: string,
  issueDate: Date | string,
): string {
  const safeName = sanitizeExportFilename(vendorName) || "Vendor";
  const datePart = formatExportDate(issueDate);
  return `PO ${safeName} ${datePart}.pdf`;
}

/** e.g. "Tata Starbucks Quote 23.06.2026.pdf" */
export function quotationPdfFilename(
  displayName: string,
  issueDate: Date | string,
): string {
  const safeName = sanitizeExportFilename(displayName) || "Quotation";
  const datePart = formatExportDate(issueDate);
  return `${safeName} Quote ${datePart}.pdf`;
}

/**
 * Derive a safe cross-platform `.pdf` filename from a quotation's saved subject,
 * falling back to `fallbackFilename` when the subject is empty or sanitizes to blank.
 */
export function buildQuotationSubjectPdfFilename(
  subject: string | null | undefined,
  fallbackFilename: string,
  documentType: "QUOTATION" | "PROFORMA_INVOICE" = "PROFORMA_INVOICE",
): string {
  if (!subject) return fallbackFilename;
  const sanitized = subject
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

/** Build a safe Content-Disposition attachment value with UTF-8 filename support. */
export function attachmentContentDisposition(filename: string): string {
  const safeFilename = filename
    .replace(/[\\/\\:*?"<>|\u0000-\u001F\u007F]/g, "")
    .replace(/[. ]+$/g, "") || "download";
  const asciiFilename = safeFilename.replace(/[^\x20-\x7E]/g, "_");
  const encodedFilename = encodeURIComponent(safeFilename).replace(
    /['()*]/g,
    (char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`,
  );
  return `attachment; filename="${asciiFilename}"; filename*=UTF-8''${encodedFilename}`;
}
