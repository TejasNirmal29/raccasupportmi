export const ACTION_COLORS = {
  ADMIN_CREATED: "green",
  ADMIN_UPDATED: "blue",
  ADMIN_DELETED: "red",
  CUSTOMER_CREATED: "green",
  CUSTOMER_UPDATED: "blue",
  CUSTOMER_DELETED: "red",
  TECHNICIAN_CREATED: "green",
  TECHNICIAN_UPDATED: "blue",
  TECHNICIAN_DELETED: "red",
  TICKET_CREATED: "green",
  TICKET_UPDATED: "blue",
  TICKET_STATUS_CHANGED: "gold",
  EXPENSE_CREATED: "green",
  EXPENSE_UPDATED: "blue",
  EXPENSE_APPROVED: "gold",
  EXPENSE_REJECTED: "red",
  QUOTATION_CREATED: "green",
  QUOTATION_UPDATED: "blue",
  QUOTATION_DELETED: "red",
  QUOTATION_APPROVED: "gold",
  QUOTATION_REJECTED: "red",
  QUOTATION_SENT: "cyan",
  QUOTATION_DUPLICATED: "geekblue",
  QUOTATION_CONVERTED: "purple",
  QUOTATION_EXPIRED: "orange",
  QUOTATION_EXPORTED: "cyan",
  QUOTATION_SETTINGS_UPDATED: "magenta",
  QUOTATION_COMMENT_ADDED: "lime",
  QUOTATION_ATTACHMENT_ADDED: "green",
  QUOTATION_ATTACHMENT_DELETED: "red",
  LOGIN: "purple",
  PASSWORD_RESET_REQUESTED: "orange",
  PASSWORD_RESET_COMPLETED: "cyan",
  BULK_UPLOAD_COMPLETED: "geekblue",
  SYSTEM_SETTINGS_UPDATED: "magenta",
};

export const ENTITY_COLORS = {
  User: "purple",
  Technician: "geekblue",
  Ticket: "blue",
  Customer: "green",
  ExpenseReport: "gold",
  Warranty: "cyan",
  ProductCategory: "magenta",
  IssueType: "orange",
  JobType: "lime",
  Quotation: "blue",
  QuotationSettings: "magenta",
};

export const ACTOR_COLORS = {
  USER: "blue",
  TECHNICIAN: "green",
};

const DETAIL_LABELS = {
  ticketNo: "Ticket Number",
  warrantyLinkStatus: "Warranty Link Status",
  customerId: "Customer ID",
  jobTypeId: "Job Type ID",
  priority: "Priority",
};

function toWords(input) {
  if (!input) return "—";
  const value = String(input)
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/[_-]+/g, " ")
    .trim();

  if (!value) return "—";

  return value
    .split(/\s+/)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1).toLowerCase())
    .join(" ");
}

export function formatAction(action) {
  return toWords(action);
}

export function formatActorType(actorType) {
  return toWords(actorType);
}

export function formatEntityType(entityType) {
  return toWords(entityType);
}

export function formatDateTime(value) {
  if (!value) return "—";
  return new Date(value).toLocaleString("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

export function formatDetailValue(value) {
  if (value === null || value === undefined || value === "") return "—";
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (Array.isArray(value)) {
    if (value.length === 0) return "—";
    return value
      .map((item) => {
        if (item && typeof item === "object") return JSON.stringify(item);
        return String(item);
      })
      .join(", ");
  }
  if (typeof value === "object") return JSON.stringify(value, null, 2);
  if (typeof value === "string" && /^[A-Z0-9_]+$/.test(value)) {
    return toWords(value);
  }
  return String(value);
}

export function detailEntries(detail) {
  if (!detail || typeof detail !== "object" || Array.isArray(detail)) return [];
  return Object.entries(detail).map(([key, value]) => ({
    key,
    label: DETAIL_LABELS[key] ?? toWords(key),
    value: formatDetailValue(value),
  }));
}

export function formatDetailPreview(detail, maxFields = 3) {
  const entries = detailEntries(detail);
  if (entries.length === 0) return "No additional details";

  const preview = entries
    .slice(0, maxFields)
    .map((entry) => `${entry.label}: ${entry.value}`)
    .join(" | ");

  if (entries.length <= maxFields) return preview;
  return `${preview} | +${entries.length - maxFields} more`;
}
