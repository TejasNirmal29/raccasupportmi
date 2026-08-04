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
