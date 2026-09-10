import { joinProductAndDescription } from "../Quotations/quotationUtils";
import { cloneSnapshot } from "@utils/undoToast";

/** Max length for the unified SKU / HSN line blank (matches line `sku` API limit). */
export const SKU_HSN_LINE_MAX = 50;

/** Select display label for a catalog product. */
export function productSelectLabel(product) {
  if (!product?.name && !product?.id) return null;
  const name = product.name || "Product";
  const sku = product.sku?.trim();
  return sku ? `${name} (${sku})` : name;
}

/**
 * Reorder line items in the form store. Caller should remount Form.List
 * (bump a key) after this so product search selects reset cleanly.
 */
export function reorderLineItems(form, from, to, listName = "lineItems") {
  if (from === to || from < 0 || to < 0) return false;
  const items = cloneSnapshot(form.getFieldValue(listName) ?? []);
  if (from >= items.length || to >= items.length) return false;
  const next = [...items];
  const [row] = next.splice(from, 1);
  next.splice(to, 0, row);
  form.setFieldsValue({ [listName]: next });
  return true;
}

/** Normalize a line's SKU / HSN blank for forms and payloads. */
export function lineSkuHsnBlank(item) {
  const raw = item?.sku?.trim() || item?.hsnSac?.trim() || "";
  return raw.slice(0, SKU_HSN_LINE_MAX);
}

/** Single UI blank value from a catalog product: prefer SKU, else HSN. */
export function productSkuHsnBlank(product) {
  const raw = product?.sku?.trim() || product?.hsnSac?.trim() || "";
  return raw.slice(0, SKU_HSN_LINE_MAX);
}

export function applyProductToQuoteLine(product) {
  if (!product?.id) return {};
  const code = productSkuHsnBlank(product);
  return {
    productId: product.id,
    productLabel: productSelectLabel(product),
    description: joinProductAndDescription(product.name, product.description),
    sku: code,
    hsnSac: code,
    uom: product.unit || "",
    unitPrice: Number(product.sellingPrice ?? product.unitPrice ?? 0),
    purchasePrice:
      product.purchasePrice != null ? Number(product.purchasePrice) : null,
    gstRate:
      product.defaultGstRate != null ? Number(product.defaultGstRate) : 18,
    warrantyMonths:
      product.defaultWarrantyMonths != null
        ? Number(product.defaultWarrantyMonths)
        : null,
  };
}

export function applyProductToEnquiryLine(product) {
  if (!product?.id) return {};
  const code = productSkuHsnBlank(product);
  return {
    productId: product.id,
    productLabel: productSelectLabel(product),
    description: joinProductAndDescription(product.name, product.description),
    sku: code || undefined,
    hsnSac: code || undefined,
    uom: product.unit || undefined,
  };
}

export function applyProductToPoLine(product) {
  if (!product?.id) return {};
  const code = productSkuHsnBlank(product);
  return {
    productId: product.id,
    productLabel: productSelectLabel(product),
    description: joinProductAndDescription(product.name, product.description),
    sku: code || undefined,
    hsnSac: code || undefined,
    uom: product.unit || undefined,
    unitPrice:
      product.purchasePrice != null
        ? Number(product.purchasePrice)
        : undefined,
    gstRate:
      product.defaultGstRate != null ? Number(product.defaultGstRate) : 18,
  };
}

export function applyProductToDcLine(product) {
  if (!product?.id) return {};
  const code = productSkuHsnBlank(product);
  return {
    productId: product.id,
    productLabel: productSelectLabel(product),
    description: joinProductAndDescription(product.name, product.description),
    sku: code || undefined,
    hsnSac: code || undefined,
    uom: product.unit || undefined,
    unitPrice:
      product.sellingPrice != null
        ? Number(product.sellingPrice)
        : product.unitPrice != null
          ? Number(product.unitPrice)
          : undefined,
    requireSerialNumbers: product.requireSerialNumbers !== false,
    trackInventory: Boolean(product.trackInventory),
    inventorySerialIds: [],
    manualSerialText: "",
    serialMode: product.requireSerialNumbers === false ? "manual" : "inventory",
  };
}

/** Merge product snapshot fields into one line item row (Form.List index). */
export function patchLineItem(form, lineIndex, patch) {
  const items = [...(form.getFieldValue("lineItems") ?? [])];
  if (!items[lineIndex]) return;
  items[lineIndex] = { ...items[lineIndex], ...patch };
  form.setFieldsValue({ lineItems: items });
}

export function clearProductLink(form, lineIndex) {
  patchLineItem(form, lineIndex, { productId: null, productLabel: null });
}
