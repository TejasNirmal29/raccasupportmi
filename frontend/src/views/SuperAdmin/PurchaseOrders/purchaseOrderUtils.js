// src/views/SuperAdmin/PurchaseOrders/purchaseOrderUtils.js
import dayjs from "dayjs";
import { storedUomOrNull, DEFAULT_UOM } from "@constants/uom";
import { SKU_HSN_LINE_MAX } from "@views/SuperAdmin/Inventory/productUtils";
import {
  isFilledPoLineItem,
  mapPoLineItemsPayload as mapPoLineItemsPayloadBase,
  poLineSkuHsnBlank,
} from "./purchaseOrderLineUtils";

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

export { isFilledPoLineItem };

export function mapPoLineItemsPayload(lineItems, preserveCodes = false) {
  return mapPoLineItemsPayloadBase(lineItems, {
    getCode: (item) => poLineSkuHsnBlank(item, SKU_HSN_LINE_MAX) || null,
    normalizeUom: storedUomOrNull,
    preserveCodes,
  });
}

export const PO_TERMS_CATEGORIES = [
  { key: "GENERAL", label: "General" },
  { key: "IT", label: "IT" },
  { key: "ELV", label: "ELV" },
  { key: "NETWORKING", label: "Networking" },
  { key: "SOFTWARE", label: "Software" },
];

export const isPoTermsPresetKey = (key) =>
  typeof key === "string" &&
  key !== "GENERAL" &&
  /^[A-Z][A-Z0-9_]{0,39}$/.test(key);

export function poTermsCategoryLabel(key) {
  const known = PO_TERMS_CATEGORIES.find((c) => c.key === key)?.label;
  if (known) return known;
  if (!key || key === "GENERAL") return "General";
  return String(key)
    .replace(/_/g, " ")
    .toLowerCase()
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

export function normalizePoTermsPresets(raw) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const out = {};
  for (const [key, val] of Object.entries(raw)) {
    if (!isPoTermsPresetKey(key)) continue;
    if (val === null || typeof val === "string") {
      out[key] = typeof val === "string" ? val.trim().slice(0, 12000) : "";
    }
  }
  return out;
}

export function resolvePoTermsForCategory(category, settings) {
  if (!category || category === "GENERAL") {
    return settings?.poDefaultTerms?.trim() || "";
  }
  const presets = normalizePoTermsPresets(settings?.poTermsPresets);
  return presets[category]?.trim() || "";
}

export function poTermsCategoryOptions(settings, currentCategory = null) {
  const generalHasText = Boolean(settings?.poDefaultTerms?.trim());
  const options = [
    {
      value: "GENERAL",
      label: generalHasText ? "General" : "General (empty)",
    },
  ];
  const presetKeys = Object.keys(
    normalizePoTermsPresets(settings?.poTermsPresets),
  );

  for (const key of presetKeys) {
    const label = poTermsCategoryLabel(key);
    const hasText = Boolean(resolvePoTermsForCategory(key, settings));
    options.push({
      value: key,
      label: hasText ? label : `${label} (empty)`,
    });
  }

  if (
    currentCategory &&
    currentCategory !== "GENERAL" &&
    !presetKeys.includes(currentCategory)
  ) {
    options.push({
      value: currentCategory,
      label: `${poTermsCategoryLabel(currentCategory)} (removed)`,
    });
  }

  return options;
}
