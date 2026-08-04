// src/views/SuperAdmin/Inventory/inventoryUtils.js

export function formatInventoryPrice(value) {
  if (value == null || value === "") return null;
  const n = Number(value);
  if (!Number.isFinite(n)) return null;
  return `₹${n.toLocaleString("en-IN", { minimumFractionDigits: 2 })}`;
}

export function stockStatus(qty, reorderLevel) {
  const q = qty == null ? null : Number(qty);
  if (q == null) return { key: "unknown", label: "—", color: "default" };
  if (q <= 0) return { key: "out", label: "Out of stock", color: "red" };
  const reorder = reorderLevel != null ? Number(reorderLevel) : null;
  if (reorder != null && q <= reorder) {
    return { key: "low", label: "Low stock", color: "orange" };
  }
  return { key: "ok", label: "In stock", color: "green" };
}

/** Colors for StatusTag using stockStatus().key */
export const STOCK_STATUS_COLORS = {
  out: "red",
  low: "orange",
  ok: "green",
  unknown: "default",
};

export const ITEM_ACTIVE_COLORS = {
  ACTIVE: "green",
  INACTIVE: "default",
};

export const SERIAL_STATUS_MAP = {
  IN_STOCK: { color: "green", label: "In stock" },
  SOLD: { color: "blue", label: "Sold" },
  RETIRED: { color: "default", label: "Retired" },
};

export const SERIAL_STATUS_COLORS = {
  IN_STOCK: "green",
  SOLD: "blue",
  RETIRED: "default",
};
