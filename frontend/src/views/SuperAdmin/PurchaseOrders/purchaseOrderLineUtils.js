// Dependency-free helpers for Vendor Purchase Order line item filtering and payload mapping.

export function poLineSkuHsnBlank(item, maxLen = 64) {
  const hsn = typeof item?.hsnSac === "string" ? item.hsnSac.trim() : "";
  const sku = typeof item?.sku === "string" ? item.sku.trim() : "";
  return (hsn || sku).slice(0, maxLen);
}

function defaultGetCode(item) {
  return poLineSkuHsnBlank(item) || null;
}

function defaultNormalizeUom(uom) {
  if (typeof uom !== "string") return null;
  const trimmed = uom.trim();
  return trimmed || null;
}

export function isFilledPoLineItem(item) {
  return Boolean(
    item?.description?.trim() &&
      item.quantity != null &&
      item.unitPrice != null,
  );
}

export function mapPoLineItemsPayload(
  lineItems,
  { getCode = defaultGetCode, normalizeUom = defaultNormalizeUom, preserveCodes = false } = {},
) {
  return (lineItems ?? [])
    .filter(isFilledPoLineItem)
    .map((item, index) => {
      const code = getCode(item) || null;
      return {
        sortOrder: index,
        lineType: "PRODUCT",
        productId: item.productId || null,
        description: item.description.trim(),
        sku: preserveCodes ? (item.sku ?? null) : code,
        uom: normalizeUom(item.uom),
        hsnSac: preserveCodes ? (item.hsnSac ?? null) : code,
        quantity: Number(item.quantity),
        unitPrice: Number(item.unitPrice),
        discountPercent: Number(item.discountPercent) || 0,
        gstRate: Number(item.gstRate) || 0,
      };
    });
}
