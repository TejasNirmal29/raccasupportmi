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

function roundPoMoney(value) {
  return Math.round((Number(value) || 0) * 100) / 100;
}

export function computeLineTaxable(
  qty,
  unitPrice,
  discountPercent,
  discountEnabled = true,
) {
  const q = Number(qty) || 0;
  const u = Number(unitPrice) || 0;
  const d = discountEnabled ? Number(discountPercent) || 0 : 0;
  const subtotal = roundPoMoney(q * u);
  const discount = roundPoMoney(subtotal * (Math.min(100, Math.max(0, d)) / 100));
  return roundPoMoney(subtotal - discount);
}

export function computeLineTotal(
  qty,
  unitPrice,
  discountPercent,
  gstRate,
  gstEnabled = true,
  discountEnabled = true,
) {
  const taxable = computeLineTaxable(
    qty,
    unitPrice,
    discountPercent,
    discountEnabled,
  );
  const tax = gstEnabled
    ? roundPoMoney(taxable * ((Number(gstRate) || 0) / 100))
    : 0;
  return roundPoMoney(taxable + tax);
}

export function computePoDraftTotals(
  lineItems,
  { gstEnabled = true, showDiscount = false } = {},
) {
  return (lineItems ?? []).reduce(
    (totals, item) => {
      const quantity = Number(item?.quantity) || 0;
      const unitPrice = Number(item?.unitPrice) || 0;
      const lineSubtotal = Math.round(quantity * unitPrice * 100) / 100;
      const discountPercent = showDiscount
        ? Math.min(100, Math.max(0, Number(item?.discountPercent) || 0))
        : 0;
      const discount = Math.round(lineSubtotal * (discountPercent / 100) * 100) / 100;
      const taxableAmount = Math.round((lineSubtotal - discount) * 100) / 100;
      const tax = gstEnabled
        ? Math.round(taxableAmount * ((Number(item?.gstRate) || 0) / 100) * 100) / 100
        : 0;

      totals.subtotal = Math.round((totals.subtotal + lineSubtotal) * 100) / 100;
      totals.discountTotal = Math.round((totals.discountTotal + discount) * 100) / 100;
      totals.taxableAmount = Math.round((totals.taxableAmount + taxableAmount) * 100) / 100;
      totals.taxTotal = Math.round((totals.taxTotal + tax) * 100) / 100;
      totals.grandTotal = Math.round((totals.grandTotal + taxableAmount + tax) * 100) / 100;
      return totals;
    },
    { subtotal: 0, discountTotal: 0, taxableAmount: 0, taxTotal: 0, grandTotal: 0 },
  );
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
