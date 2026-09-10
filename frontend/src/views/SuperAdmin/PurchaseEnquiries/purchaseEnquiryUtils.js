// src/views/SuperAdmin/PurchaseEnquiries/purchaseEnquiryUtils.js
import dayjs from "dayjs";
import { storedUomOrNull } from "@constants/uom";
import { lineSkuHsnBlank } from "@views/SuperAdmin/Inventory/productUtils";

export const ENQUIRY_STATUS_COLORS = {
  DRAFT: "default",
  SENT: "processing",
  QUOTED: "purple",
  CLOSED: "success",
  CANCELLED: "error",
};

/** Only DRAFT enquiries can be edited (align with backend). */
export function isEnquiryEditable(status) {
  return status === "DRAFT";
}

export function canSendEnquiry(status) {
  return status === "DRAFT";
}

export function canCloseEnquiry(status) {
  return Boolean(status) && !["CLOSED", "CANCELLED"].includes(status);
}

export function canConvertEnquiry(status) {
  return ["DRAFT", "SENT", "QUOTED"].includes(status);
}

export const ENQUIRY_STATUS_OPTIONS = [
  { value: "DRAFT", label: "Draft" },
  { value: "SENT", label: "Sent" },
  { value: "QUOTED", label: "Quoted" },
  { value: "CLOSED", label: "Closed" },
  { value: "CANCELLED", label: "Cancelled" },
];

export const EMPTY_ENQUIRY_LINE = {
  productId: null,
  productLabel: null,
  description: undefined,
  sku: undefined,
  hsnSac: undefined,
  uom: undefined,
  quantity: 1,
  notes: undefined,
};

export function createEmptyEnquiryLine(overrides = {}) {
  return {
    ...EMPTY_ENQUIRY_LINE,
    ...overrides,
  };
}

export function formatEnquiryDate(value) {
  if (!value) return "—";
  return dayjs(value).format("DD-MMM-YYYY");
}

export function toEnquiryDatePayload(value) {
  return value?.format ? value.format("YYYY-MM-DD") : value;
}

export function isFilledEnquiryLineItem(item) {
  return Boolean(
    item?.description?.trim() &&
      item.quantity != null &&
      lineSkuHsnBlank(item),
  );
}

export function mapEnquiryLineItemsPayload(lineItems) {
  return (lineItems || [])
    .filter(isFilledEnquiryLineItem)
    .map((li, index) => {
      const code = lineSkuHsnBlank(li) || null;
      return {
        sortOrder: index,
        productId: li.productId || null,
        description: li.description.trim(),
        sku: code,
        hsnSac: code,
        uom: storedUomOrNull(li.uom),
        quantity: Number(li.quantity),
        notes: li.notes?.trim() || null,
      };
    });
}
