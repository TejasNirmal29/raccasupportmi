import { useSelector } from "react-redux";
import {
  canPayCloseUser,
  isExpenseAssignee,
  isExpenseSubmitter,
  isFinalSuperAdminUser,
  isAccountsUser,
  normalizeExpenseStatus,
} from "@constants/expenseWorkflow";

export function useExpenseActorFlags() {
  const user = useSelector((s) => s.auth?.user);
  return {
    user,
    isEmployee: user?.role === "TECHNICIAN",
    isAdminPortal: user?.role === "SUPER_ADMIN",
    isSa: isFinalSuperAdminUser(user),
    isAccounts: isAccountsUser(user),
    canPayClose: canPayCloseUser(user),
  };
}

export function getWorkflowFlags(expense, actor) {
  const status = normalizeExpenseStatus(expense?.status);
  const isAssignee = isExpenseAssignee(expense, actor.user);
  const isSubmitter = isExpenseSubmitter(expense, actor.user);
  const closed = ["CLOSED", "CANCELLED"].includes(status);
  const terminal = ["PAID", "REJECTED", "CLOSED", "CANCELLED"].includes(status);
  const canPayClose =
    status === "PENDING_PAYMENT" &&
    (actor.canPayClose ||
      (isAssignee && actor.user?.role === "SUPER_ADMIN"));

  return {
    status,
    showDraftActions: status === "DRAFT" && isSubmitter,
    showAssigneeActions: status === "PENDING_ASSIGNEE" && isAssignee,
    showFinalApprove: status === "PENDING_ASSIGNEE" && actor.isSa,
    showCancelClose:
      actor.isSa &&
      !["DRAFT", "PAID", "CLOSED", "CANCELLED"].includes(status),
    showPayClose: canPayClose,
    showAssignPayment: status === "PENDING_PAYMENT" && actor.isSa,
    showSendToSa:
      status === "PENDING_PAYMENT" && actor.isAccounts && !actor.isSa,
    canWriteThread:
      !closed &&
      status !== "DRAFT" &&
      (isSubmitter ||
        isAssignee ||
        actor.isSa ||
        (actor.isAccounts &&
          (status === "PENDING_PAYMENT" || status === "PAID"))) &&
      // Rejected: submitter/SA can still discuss; Paid: same as backend
      (status !== "REJECTED" || isSubmitter || actor.isSa),
    isTerminal: terminal,
  };
}
