/** Quotation module design tokens — 8px grid, SaaS palette */
export const Q = {
  brand: "#701A40",
  brandLight: "#701A4018",
  purple: "#7c3aed",
  success: "#15803d",
  warn: "#d97706",
  danger: "#dc2626",
  sky: "#0284c7",
  border: "#e2e8f0",
  muted: "#64748b",
  text: "#1f2937",
  bg: "#f8fafc",
  white: "#ffffff",
  fontFamily:
    '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif',
  radius: 12,
  radiusSm: 8,
  shadow: "0 1px 4px rgba(0,0,0,0.05)",
  shadowMd: "0 4px 12px rgba(0,0,0,0.08)",
  transition: "all 0.25s ease",
  spacing: { xs: 8, sm: 16, md: 24, lg: 32, xl: 40 },
};

export const CARD_STYLE = {
  borderRadius: Q.radius,
  border: `1px solid ${Q.border}`,
  boxShadow: Q.shadow,
};

export const STATUS_CONFIG = {
  DRAFT: { color: "#6b7280", bg: "#f3f4f6", label: "Draft" },
  SENT: { color: "#15803d", bg: "#dcfce7", label: "Completed" },
  ACCEPTED: { color: "#15803d", bg: "#dcfce7", label: "Approved" },
  REJECTED: { color: "#dc2626", bg: "#fee2e2", label: "Rejected" },
  EXPIRED: { color: "#d97706", bg: "#fef3c7", label: "Expired" },
  CONVERTED: { color: "#7c3aed", bg: "#ede9fe", label: "Converted" },
  CLOSED: { color: "#64748b", bg: "#f1f5f9", label: "Closed" },
};

export const formatInr = (n) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(Number(n) || 0);
