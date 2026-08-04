// src/modules/purchase-orders/status-transitions.mts

import { PurchaseOrderStatus } from "@prisma/client.ts";
import { AppError } from "@/middlewares/error.middleware.mts";

export const NON_EDITABLE_STATUSES: readonly PurchaseOrderStatus[] = [
  PurchaseOrderStatus.REJECTED,
  PurchaseOrderStatus.EXPIRED,
  PurchaseOrderStatus.ACCEPTED,
];

export const NON_DELETABLE_STATUSES: readonly PurchaseOrderStatus[] = [
  PurchaseOrderStatus.ACCEPTED,
];

export function isEditableStatus(status: PurchaseOrderStatus): boolean {
  return !NON_EDITABLE_STATUSES.includes(status);
}

export function isDeletableStatus(status: PurchaseOrderStatus): boolean {
  return !NON_DELETABLE_STATUSES.includes(status);
}

export const EDIT_TRANSITIONS: Partial<
  Record<PurchaseOrderStatus, PurchaseOrderStatus[]>
> = {
  [PurchaseOrderStatus.DRAFT]: [PurchaseOrderStatus.SENT],
  [PurchaseOrderStatus.SENT]: [PurchaseOrderStatus.DRAFT],
};

export const WORKFLOW_TRANSITIONS: {
  submit: Partial<Record<PurchaseOrderStatus, PurchaseOrderStatus>>;
  approve: Partial<Record<PurchaseOrderStatus, PurchaseOrderStatus>>;
  reject: Partial<Record<PurchaseOrderStatus, PurchaseOrderStatus>>;
} = {
  submit: { [PurchaseOrderStatus.DRAFT]: PurchaseOrderStatus.SENT },
  approve: { [PurchaseOrderStatus.SENT]: PurchaseOrderStatus.ACCEPTED },
  reject: { [PurchaseOrderStatus.SENT]: PurchaseOrderStatus.REJECTED },
};

export function assertEditStatusTransition(
  from: PurchaseOrderStatus,
  to: PurchaseOrderStatus,
): void {
  if (from === to) return;
  if (EDIT_TRANSITIONS[from]?.includes(to)) return;
  throw new AppError(
    `Invalid purchase order status transition: ${from} → ${to}. Use the submit/approve/reject endpoints for workflow changes.`,
    400,
  );
}

export function assertPurchaseOrderEditable(status: PurchaseOrderStatus): void {
  if (!isEditableStatus(status)) {
    throw new AppError(
      `Purchase order is ${status.toLowerCase()} and can no longer be edited`,
      400,
    );
  }
}

export function assertPurchaseOrderDeletable(status: PurchaseOrderStatus): void {
  if (!isDeletableStatus(status)) {
    throw new AppError(
      `Purchase order is ${status.toLowerCase()} and cannot be deleted`,
      400,
    );
  }
}

function assertWorkflowTransition(
  action: keyof typeof WORKFLOW_TRANSITIONS,
  from: PurchaseOrderStatus,
  label: string,
): PurchaseOrderStatus {
  const to = WORKFLOW_TRANSITIONS[action][from];
  if (!to) {
    throw new AppError(
      `Cannot ${label} a purchase order in ${from.toLowerCase()} status`,
      400,
    );
  }
  return to;
}

export function assertSubmitTransition(
  from: PurchaseOrderStatus,
): PurchaseOrderStatus {
  return assertWorkflowTransition("submit", from, "submit");
}

export function assertApproveTransition(
  from: PurchaseOrderStatus,
): PurchaseOrderStatus {
  return assertWorkflowTransition("approve", from, "approve");
}

export function assertRejectTransition(
  from: PurchaseOrderStatus,
): PurchaseOrderStatus {
  return assertWorkflowTransition("reject", from, "reject");
}
