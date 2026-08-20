/** SKU and HSN are one field in the quote UI; persist/read either column. */
export function lineSkuHsn(item: {
  hsnSac?: string | null;
  sku?: string | null;
} | null | undefined): string | null {
  const value = item?.hsnSac?.trim() || item?.sku?.trim() || "";
  return value || null;
}

export const DEFAULT_LINE_UOM = "Nos.";
