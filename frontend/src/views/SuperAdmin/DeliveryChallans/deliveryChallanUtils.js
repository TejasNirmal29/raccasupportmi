import dayjs from "dayjs";

export const DC_STATUS_COLORS = {
  DRAFT: "default",
  DISPATCHED: "success",
  CANCELLED: "error",
};

export const DC_STATUS_OPTIONS = [
  { value: "DRAFT", label: "Draft" },
  { value: "DISPATCHED", label: "Dispatched" },
  { value: "CANCELLED", label: "Cancelled" },
];

export const DC_REMARK_OPTIONS = [
  { value: "REGULAR_SALES", label: "Regular Sales" },
  { value: "DEMO", label: "Demo" },
  { value: "RETURN", label: "Return" },
  { value: "REPLACEMENT", label: "Replacement" },
  { value: "OTHERS", label: "Others" },
];

export const DC_REMARK_LABEL = Object.fromEntries(
  DC_REMARK_OPTIONS.map(({ value, label }) => [value, label]),
);

export const DC_DEFAULT_ACKNOWLEDGMENT =
  "Received the above mentioned goods in good order & condition.";

export function isDcEditable(status) {
  return status === "DRAFT";
}

export function isDcNoEditable(status) {
  return status === "DRAFT" || status === "DISPATCHED";
}

export function formatDcBranchLabel(branch) {
  if (!branch) return "—";
  return branch.name || branch.code || "—";
}

export function formatDcDisplay(branch, dcNo) {
  return `${formatDcBranchLabel(branch)} · ${dcNo || "—"}`;
}

export function formatDcDate(value) {
  if (!value) return "—";
  return dayjs(value).format("DD-MMM-YYYY");
}

export function toDcDatePayload(value) {
  return value?.format ? value.format("YYYY-MM-DD") : value;
}

export function parseSerialLines(raw) {
  return String(raw || "")
    .split(/[\n,;]+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

export const EMPTY_DC_LINE = {
  productId: null,
  description: undefined,
  sku: undefined,
  hsnSac: undefined,
  uom: "No.",
  quantity: 1,
  unitPrice: undefined,
  remark: "REGULAR_SALES",
  remarkOther: undefined,
  serialMode: "inventory",
  inventorySerialIds: [],
  inventorySerialOptions: [],
  manualSerialText: "",
  requireSerialNumbers: true,
  trackInventory: false,
};

export function mapDcLineItemsPayload(items = []) {
  return items.map((item, index) => {
    const serialMode = item.serialMode === "manual" ? "manual" : "inventory";
    const serials =
      serialMode === "manual"
        ? parseSerialLines(item.manualSerialText).map((serialNumber) => ({
            serialNumber,
          }))
        : (item.inventorySerialIds ?? []).map((id) => {
            const hit = (item.inventorySerialOptions ?? []).find(
              (s) => s.id === id,
            );
            return {
              inventorySerialId: id,
              serialNumber: hit?.serialNumber || id,
            };
          });

    // Unified "SKU / HSN" form field maps to both columns for PDF/export.
    const code = item.sku?.trim() || item.hsnSac?.trim() || null;

    return {
      sortOrder: index,
      description: item.description?.trim(),
      sku: code,
      hsnSac: code,
      uom: item.uom?.trim() || null,
      quantity: Number(item.quantity) || 0,
      unitPrice:
        item.unitPrice === undefined || item.unitPrice === null
          ? null
          : Number(item.unitPrice),
      productId: item.productId || null,
      remark: item.remark || "REGULAR_SALES",
      remarkOther:
        item.remark === "OTHERS" ? item.remarkOther?.trim() || null : null,
      serials,
    };
  });
}
