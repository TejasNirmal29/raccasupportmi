import React from "react";
import StatusTag from "@components/StatusTag";

export const EXPENSE_STATUS_LABELS = {
  DRAFT: "Draft",
  PENDING: "Pending assignee",
  PENDING_BRANCH_HEAD: "Pending assignee",
  PENDING_SUPER_ADMIN: "Pending assignee",
  PENDING_ASSIGNEE: "Pending assignee",
  PENDING_PAYMENT: "Pending payment",
  QUERY_RAISED: "Query raised",
  RESUBMITTED: "Resubmitted",
  APPROVED: "Pending payment",
  PAID: "Paid",
  REJECTED: "Rejected",
  CANCELLED: "Cancelled",
  CLOSED: "Closed",
};

export const EXPENSE_STATUS_COLORS = {
  DRAFT: "default",
  PENDING: "gold",
  PENDING_BRANCH_HEAD: "gold",
  PENDING_SUPER_ADMIN: "gold",
  PENDING_ASSIGNEE: "gold",
  PENDING_PAYMENT: "blue",
  QUERY_RAISED: "orange",
  RESUBMITTED: "processing",
  APPROVED: "blue",
  PAID: "success",
  REJECTED: "error",
  CANCELLED: "default",
  CLOSED: "default",
};

export const EXPENSE_STATUS_FILTER_OPTIONS = [
  { label: "Draft", value: "DRAFT" },
  { label: "Pending assignee", value: "PENDING_ASSIGNEE" },
  { label: "Query raised", value: "QUERY_RAISED" },
  { label: "Pending payment", value: "PENDING_PAYMENT" },
  { label: "Paid", value: "PAID" },
  { label: "Rejected", value: "REJECTED" },
  { label: "Closed", value: "CLOSED" },
  { label: "Cancelled", value: "CANCELLED" },
];

export const EXPENSE_PAYMENT_METHODS = [
  { label: "Bank transfer", value: "BANK_TRANSFER" },
  { label: "UPI", value: "UPI" },
  { label: "Cheque", value: "CHEQUE" },
  { label: "Cash", value: "CASH" },
  { label: "Other", value: "OTHER" },
];

export const EXPENSE_ASSIGNMENT_ACTION_LABELS = {
  ASSIGN: "Assigned",
  ACCEPT: "Approved",
  FORWARD: "Forwarded",
  REJECT: "Rejected",
  FINAL_APPROVE: "Final approved",
  SEND_TO_SA: "Sent to System Admin",
  PAYMENT_CLOSE: "Payment closed",
  CANCEL_CLOSE: "Cancel closed",
};

export function normalizeExpenseStatus(status) {
  if (status === "PENDING" || status === "PENDING_BRANCH_HEAD") {
    return "PENDING_ASSIGNEE";
  }
  if (status === "PENDING_SUPER_ADMIN" || status === "RESUBMITTED") {
    return "PENDING_ASSIGNEE";
  }
  if (status === "APPROVED") return "PENDING_PAYMENT";
  return status;
}

export function isFinalSuperAdminUser(user) {
  return user?.role === "SUPER_ADMIN" && Boolean(user.isSystemAdmin);
}

export function isAccountsUser(user) {
  return user?.role === "SUPER_ADMIN" && user?.orgRoleCode === "HR_FINANCE";
}

export function canPayCloseUser(user) {
  return isFinalSuperAdminUser(user) || isAccountsUser(user);
}

export function isExpenseSubmitter(expense, user) {
  if (!expense || !user?.id) return false;
  if (user.role === "TECHNICIAN") return expense.submittedByTechId === user.id;
  return expense.submittedByUserId === user.id;
}

export function isExpenseAssignee(expense, user) {
  if (!expense || !user?.id) return false;
  if (user.role === "TECHNICIAN") return expense.assigneeTechId === user.id;
  return expense.assigneeUserId === user.id;
}

export function assigneeDisplayName(expense) {
  return (
    expense?.assigneeUser?.name ||
    expense?.assigneeTech?.fullName ||
    null
  );
}

export function encodeAssigneeValue(type, id) {
  return `${type}:${id}`;
}

export function decodeAssigneeValue(value) {
  if (!value || typeof value !== "string" || !value.includes(":")) {
    return null;
  }
  const [type, ...rest] = value.split(":");
  const id = rest.join(":");
  if ((type !== "USER" && type !== "TECHNICIAN") || !id) return null;
  return { assigneeType: type, assigneeId: id };
}

export function isExpenseEditableStatus(status) {
  const s = normalizeExpenseStatus(status);
  return s === "DRAFT" || s === "PENDING_ASSIGNEE";
}

export function canEditExpense(expense, user) {
  if (!expense || !user?.id) return false;
  if (!isExpenseEditableStatus(expense.status)) return false;
  if (isExpenseSubmitter(expense, user)) return true;
  if (isExpenseAssignee(expense, user)) return true;
  if (isFinalSuperAdminUser(user)) return true;
  return false;
}

export function ExpenseStatusTag({ status }) {
  if (!status) return null;
  return (
    <StatusTag
      status={status}
      label={EXPENSE_STATUS_LABELS[status] ?? status}
      colors={EXPENSE_STATUS_COLORS}
    />
  );
}
