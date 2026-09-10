// src/views/SuperAdmin/PurchaseOrders/purchaseOrderUtils.js
import dayjs from "dayjs";
import { storedUomOrNull, DEFAULT_UOM } from "@constants/uom";
import { lineSkuHsnBlank } from "@views/SuperAdmin/Inventory/productUtils";

export const PO_STATUS_COLORS = {
  DRAFT: "default",
  SENT: "processing",
  ACCEPTED: "success",
  REJECTED: "error",
  EXPIRED: "warning",
};

/** Statuses that cannot be edited (align with backend NON_EDITABLE_STATUSES). */
export const PO_LOCKED_STATUSES = ["ACCEPTED", "REJECTED", "EXPIRED"];

export function isPoEditable(status) {
  return Boolean(status) && !PO_LOCKED_STATUSES.includes(status);
}

/** Soft-delete allowed except ACCEPTED (align with backend NON_DELETABLE_STATUSES). */
export function isPoDeletable(status) {
  return Boolean(status) && status !== "ACCEPTED";
}

export const PO_STATUS_OPTIONS = [
  { value: "DRAFT", label: "Draft" },
  { value: "SENT", label: "Sent" },
  { value: "ACCEPTED", label: "Accepted" },
  { value: "REJECTED", label: "Rejected" },
  { value: "EXPIRED", label: "Expired" },
];

export function formatPoCurrency(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return "—";
  return `₹${n.toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function formatPoDate(value) {
  if (!value) return "—";
  return dayjs(value).format("DD-MMM-YYYY");
}

export function toPoDatePayload(value) {
  return value?.format ? value.format("YYYY-MM-DD") : value;
}

export function computeLineTaxable(qty, unitPrice, discountPercent) {
  const q = Number(qty) || 0;
  const u = Number(unitPrice) || 0;
  const d = Number(discountPercent) || 0;
  return Math.round(q * u * (1 - d / 100) * 100) / 100;
}

export function computeLineTotal(qty, unitPrice, discountPercent, gstRate) {
  const taxable = computeLineTaxable(qty, unitPrice, discountPercent);
  const tax = Math.round(taxable * ((Number(gstRate) || 0) / 100) * 100) / 100;
  return Math.round((taxable + tax) * 100) / 100;
}

export const PO_LINE_LIMITS = {
  description: 20000,
  sku: 50,
  uom: 20,
  hsnSac: 50,
};

export const EMPTY_PO_LINE_ITEM = {
  productId: null,
  productLabel: null,
  description: undefined,
  sku: undefined,
  uom: DEFAULT_UOM,
  hsnSac: undefined,
  quantity: 1,
  unitPrice: undefined,
  discountPercent: 0,
  gstRate: 18,
};

export function createEmptyPoLineItem(overrides = {}) {
  return {
    ...EMPTY_PO_LINE_ITEM,
    ...overrides,
  };
}

export function isFilledPoLineItem(item) {
  return Boolean(
    item?.description?.trim() &&
      item.quantity != null &&
      item.unitPrice != null &&
      lineSkuHsnBlank(item),
  );
}

export function mapPoLineItemsPayload(lineItems) {
  return (lineItems ?? [])
    .filter(isFilledPoLineItem)
    .map((item, index) => {
      const code = lineSkuHsnBlank(item) || null;
      return {
        sortOrder: index,
        lineType: "PRODUCT",
        productId: item.productId || null,
        description: item.description.trim(),
        sku: code,
        uom: storedUomOrNull(item.uom),
        hsnSac: code,
        quantity: Number(item.quantity),
        unitPrice: Number(item.unitPrice),
        discountPercent: Number(item.discountPercent) || 0,
        gstRate: Number(item.gstRate) || 0,
      };
    });
}
