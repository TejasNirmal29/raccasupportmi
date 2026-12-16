// Dependency-free helpers for Vendor Purchase Order line item filtering and payload mapping.

function defaultGetCode(item) {
  const raw = item?.sku ?? item?.hsnSac;
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  return trimmed || null;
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
  { getCode = defaultGetCode, normalizeUom = defaultNormalizeUom } = {},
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
        sku: code,
        uom: normalizeUom(item.uom),
        hsnSac: code,
        quantity: Number(item.quantity),
        unitPrice: Number(item.unitPrice),
        discountPercent: Number(item.discountPercent) || 0,
        gstRate: Number(item.gstRate) || 0,
      };
    });
}
