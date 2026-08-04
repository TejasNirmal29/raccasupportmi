import type { QuotationLineItemDto } from "./interface.mts";
import { lineItemDetailLines, lineItemTitle } from "./quotation-letter-common.mts";

export function formatWarrantyLabel(
  warrantyMonths?: number | null,
  warrantyNotes?: string | null,
): string | null {
  const months = warrantyMonths != null && warrantyMonths > 0 ? warrantyMonths : null;
  const notes = warrantyNotes?.trim() || null;
  if (!months && !notes) return null;
  const parts: string[] = [];
  if (months) parts.push(`${months} month${months === 1 ? "" : "s"}`);
  if (notes) parts.push(notes);
  return parts.join(" — ");
}

export function productDescriptionWithWarranty(item: {
  description: string;
  warrantyMonths?: number | null;
  warrantyNotes?: string | null;
}): string {
  return productDescriptionForPdf(item);
}

/**
 * PDF-friendly description — title + limited detail lines so large quotes stay readable.
 * @param maxDetailLines  max spec lines under the title (warranty counts separately)
 */
export function productDescriptionForPdf(
  item: {
    description: string;
    warrantyMonths?: number | null;
    warrantyNotes?: string | null;
  },
  maxDetailLines = 4,
): string {
  const title = lineItemTitle(item.description);
  const details = lineItemDetailLines(item.description).slice(
    0,
    Math.max(0, maxDetailLines),
  );
  const lines = [title, ...details];
  const warranty = formatWarrantyLabel(item.warrantyMonths, item.warrantyNotes);
  if (warranty) lines.push(`Warranty: ${warranty}`);
  return lines.join("\n");
}

export function productSummaryDescriptionText(item: QuotationLineItemDto): string {
  const details = lineItemDetailLines(item.description);
  const warranty = formatWarrantyLabel(item.warrantyMonths, item.warrantyNotes);
  const parts = details.length > 0 ? [...details] : [];
  if (warranty) parts.push(`Warranty: ${warranty}`);
  return parts.length > 0 ? parts.join("; ") : "—";
}
