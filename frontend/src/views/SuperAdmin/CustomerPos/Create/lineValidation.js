export function isTrulyBlankCustomerPoLine(line) {
  return (
    !line?.productId &&
    !line?.description?.trim() &&
    !line?.sku?.trim() &&
    !line?.uom?.trim() &&
    !line?.hsnSac?.trim()
  );
}

/**
 * Validates Customer PO line items before save.
 * An empty lines array is intentionally allowed.
 * Truly blank rows (no productId, description, sku, uom, or hsnSac) are silently skipped.
 * Any non-blank row must have a catalog productId or non-empty description, and a positive finite orderedQty.
 *
 * @param {Array<object>} lines
 * @returns {{ valid: true } | { valid: false, rowNumber: number, reason: "missing_item" | "invalid_qty", message: string, description: string }}
 */
export function validateCustomerPoLines(lines) {
  if (!Array.isArray(lines) || lines.length === 0) {
    return { valid: true };
  }

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    const rowNumber = i + 1;

    if (isTrulyBlankCustomerPoLine(line)) {
      continue;
    }

    if (!line?.productId && !line?.description?.trim()) {
      return {
        valid: false,
        rowNumber,
        reason: "missing_item",
        message: `Row ${rowNumber} is missing a product or description`,
        description: `Select a catalog product or enter a description for row ${rowNumber} before saving.`,
      };
    }

    const qty = Number(line.orderedQty);
    if (!Number.isFinite(qty) || qty <= 0) {
      return {
        valid: false,
        rowNumber,
        reason: "invalid_qty",
        message: `Row ${rowNumber} has an invalid quantity`,
        description: `Enter a positive quantity for row ${rowNumber} or remove the row before saving.`,
      };
    }
  }

  return { valid: true };
}

export function buildCustomerPoLinesPayload(lines) {
  return (lines ?? [])
    .filter((line) => !isTrulyBlankCustomerPoLine(line))
    .map((line) => ({
      ...(line.id ? { id: line.id } : {}),
      ...(line.productId ? { productId: line.productId } : {}),
      description: line.description?.trim() || undefined,
      sku: line.sku ?? null,
      uom: line.uom ?? null,
      hsnSac: line.hsnSac ?? null,
      orderedQty: Number(line.orderedQty),
    }));
}
