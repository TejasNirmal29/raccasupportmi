import {
  ActorType,
  AuditAction,
  ExpenseAssignmentAction,
  ExpenseStatus,
  NotificationType,
} from "@prisma/client.ts";
import { prisma } from "@/lib/prisma.mts";
import { AppError } from "@/middlewares/error.middleware.mts";
import type { JWTPayload } from "@/lib/jwt.mts";
import AuditService, {
  auditPerformerFields,
} from "@/utils/audit.service.mts";

/** Statuses shown as “pending assignee / pending review” in the UI. */
export const PENDING_REVIEW_STATUSES: ExpenseStatus[] = [
  ExpenseStatus.PENDING,
  ExpenseStatus.PENDING_BRANCH_HEAD,
  ExpenseStatus.PENDING_SUPER_ADMIN,
  ExpenseStatus.PENDING_ASSIGNEE,
  ExpenseStatus.RESUBMITTED,
];

export function normalizeExpenseStatus(status: ExpenseStatus): ExpenseStatus {
  if (status === ExpenseStatus.PENDING) return ExpenseStatus.PENDING_ASSIGNEE;
  if (status === ExpenseStatus.PENDING_BRANCH_HEAD) {
    return ExpenseStatus.PENDING_ASSIGNEE;
  }
  if (status === ExpenseStatus.PENDING_SUPER_ADMIN) {
    return ExpenseStatus.PENDING_ASSIGNEE;
  }
  if (status === ExpenseStatus.QUERY_RAISED) {
    return ExpenseStatus.PENDING_ASSIGNEE;
  }
  if (status === ExpenseStatus.RESUBMITTED) {
    return ExpenseStatus.PENDING_ASSIGNEE;
  }
  if (status === ExpenseStatus.APPROVED) return ExpenseStatus.PENDING_PAYMENT;
  return status;
}

export function isEditableStatus(status: ExpenseStatus): boolean {
  const s = normalizeExpenseStatus(status);
  return (
    s === ExpenseStatus.DRAFT || s === ExpenseStatus.PENDING_ASSIGNEE
  );
}

/** Who may edit expense fields (mirrors frontend canEditExpense). */
export function canEditExpenseActor(
  expense: {
    submittedByUserId: string | null;
    submittedByTechId: string | null;
    assigneeUserId?: string | null;
    assigneeTechId?: string | null;
    status: ExpenseStatus;
  },
  actor: JWTPayload,
): boolean {
  if (!isEditableStatus(expense.status)) return false;
  if (isSubmitter(expense, actor)) return true;
  if (isCurrentAssignee(expense, actor)) return true;
  if (isFinalSuperAdminApprover(actor)) return true;
  return false;
}

export function isSubmitter(
  expense: {
    submittedByUserId: string | null;
    submittedByTechId: string | null;
  },
  actor: JWTPayload,
): boolean {
  if (actor.role === "TECHNICIAN") {
    return expense.submittedByTechId === actor.id;
  }
  return expense.submittedByUserId === actor.id;
}

export function isCurrentAssignee(
  expense: {
    assigneeUserId?: string | null;
    assigneeTechId?: string | null;
  },
  actor: JWTPayload,
): boolean {
  if (actor.role === "TECHNICIAN") {
    return expense.assigneeTechId === actor.id;
  }
  return expense.assigneeUserId === actor.id;
}

export async function loadActorOrgRoleCode(
  actor: JWTPayload,
): Promise<string | null> {
  if (actor.role === "TECHNICIAN") {
    const tech = await prisma.technician.findUnique({
      where: { id: actor.id },
      select: { orgRole: { select: { code: true } } },
    });
    return tech?.orgRole?.code ?? null;
  }
  const user = await prisma.user.findUnique({
    where: { id: actor.id },
    select: { orgRole: { select: { code: true } } },
  });
  return user?.orgRole?.code ?? null;
}

/** Final expense approval: System Admin checkbox only. */
export function isFinalSuperAdminApprover(
  actor: JWTPayload,
  _orgRoleCode?: string | null,
): boolean {
  return actor.role === "SUPER_ADMIN" && Boolean(actor.isSystemAdmin);
}

export function isAccountsRole(
  actor: JWTPayload,
  orgRoleCode: string | null,
): boolean {
  return actor.role === "SUPER_ADMIN" && orgRoleCode === "HR_FINANCE";
}

export function canPayCloseExpense(
  actor: JWTPayload,
  orgRoleCode: string | null,
  expense?: {
    status: ExpenseStatus;
    assigneeUserId?: string | null;
    assigneeTechId?: string | null;
  } | null,
): boolean {
  if (
    isFinalSuperAdminApprover(actor, orgRoleCode) ||
    isAccountsRole(actor, orgRoleCode)
  ) {
    return true;
  }
  // Payment assignees are admin users only
  return Boolean(
    expense &&
      actor.role === "SUPER_ADMIN" &&
      normalizeExpenseStatus(expense.status) === ExpenseStatus.PENDING_PAYMENT &&
      isCurrentAssignee(expense, actor),
  );
}

export const FINAL_EXPENSE_APPROVER_WHERE = {
  isActive: true,
  role: "SUPER_ADMIN" as const,
  isSystemAdmin: true,
};

export function isBranchHeadRole(orgRoleCode: string | null): boolean {
  return orgRoleCode === "BRANCH_HEAD";
}

export type AssigneeKind = "USER" | "TECHNICIAN";

export async function resolveAssigneePerson(
  kind: AssigneeKind,
  id: string,
): Promise<{ kind: AssigneeKind; id: string; name: string }> {
  if (kind === "USER") {
    const user = await prisma.user.findFirst({
      where: { id, isActive: true, role: "SUPER_ADMIN" },
      select: { id: true, name: true },
    });
    if (!user) {
      throw new AppError("Selected admin assignee was not found or is inactive", 400);
    }
    return { kind, id: user.id, name: user.name };
  }
  const tech = await prisma.technician.findFirst({
    where: { id, isActive: true },
    select: { id: true, fullName: true, email: true },
  });
  if (!tech) {
    throw new AppError(
      "Selected technician assignee was not found or is inactive",
      400,
    );
  }
  const email = tech.email?.trim();
  if (email) {
    const admin = await prisma.user.findFirst({
      where: {
        isActive: true,
        role: "SUPER_ADMIN",
        email: { equals: email, mode: "insensitive" },
      },
      select: { id: true, name: true },
    });
    if (admin) {
      return { kind: "USER", id: admin.id, name: admin.name };
    }
  }

  return { kind: "TECHNICIAN", id: tech.id, name: tech.fullName };
}

export async function recordStatusHistory(input: {
  expenseId: string;
  fromStatus: ExpenseStatus | null;
  toStatus: ExpenseStatus;
  actor: JWTPayload;
  note?: string | null;
}): Promise<void> {
  const isTech = input.actor.role === "TECHNICIAN";
  await prisma.expenseStatusHistory.create({
    data: {
      expenseId: input.expenseId,
      fromStatus: input.fromStatus,
      toStatus: input.toStatus,
      changedByName: input.actor.name,
      note: input.note ?? null,
      ...(isTech
        ? { changedByTechId: input.actor.id }
        : { changedByUserId: input.actor.id }),
    },
  });
}

export async function recordAssignmentEvent(input: {
  expenseId: string;
  action: ExpenseAssignmentAction;
  actor: JWTPayload;
  note?: string | null;
  fromUserId?: string | null;
  fromTechId?: string | null;
  toUserId?: string | null;
  toTechId?: string | null;
}): Promise<void> {
  const isTech = input.actor.role === "TECHNICIAN";
  await prisma.expenseAssignmentEvent.create({
    data: {
      expenseId: input.expenseId,
      action: input.action,
      note: input.note ?? null,
      actorName: input.actor.name,
      ...(isTech
        ? { actorTechId: input.actor.id }
        : { actorUserId: input.actor.id }),
      fromUserId: input.fromUserId ?? null,
      fromTechId: input.fromTechId ?? null,
      toUserId: input.toUserId ?? null,
      toTechId: input.toTechId ?? null,
    },
  });
}

export async function notifyAdmins(
  recipientIds: string[],
  payload: {
    type: NotificationType;
    title: string;
    body: string;
    entityId: string;
  },
): Promise<void> {
  const unique = [...new Set(recipientIds)].filter(Boolean);
  if (!unique.length) return;
  await prisma.notification.createMany({
    data: unique.map((recipientId) => ({
      ...payload,
      recipientId,
      entityType: "ExpenseReport",
    })),
  });
}

export async function notifyTechnician(
  technicianId: string | null | undefined,
  payload: {
    type: NotificationType;
    title: string;
    body: string;
    entityId: string;
  },
): Promise<void> {
  if (!technicianId) return;
  await prisma.techNotification.create({
    data: {
      ...payload,
      recipientId: technicianId,
      entityType: "ExpenseReport",
    },
  });
}

export async function notifySubmitter(
  expense: {
    submittedByUserId: string | null;
    submittedByTechId: string | null;
    id: string;
  },
  payload: {
    type: NotificationType;
    title: string;
    body: string;
  },
): Promise<void> {
  if (expense.submittedByTechId) {
    await notifyTechnician(expense.submittedByTechId, {
      ...payload,
      entityId: expense.id,
    });
    return;
  }
  if (expense.submittedByUserId) {
    await notifyAdmins([expense.submittedByUserId], {
      ...payload,
      entityId: expense.id,
    });
  }
}

export async function notifyAssignee(
  assignee: { kind: AssigneeKind; id: string },
  payload: {
    type: NotificationType;
    title: string;
    body: string;
    entityId: string;
  },
): Promise<void> {
  if (assignee.kind === "TECHNICIAN") {
    await notifyTechnician(assignee.id, payload);
    return;
  }
  await notifyAdmins([assignee.id], payload);
}

export async function findFinalApproverUserIds(): Promise<string[]> {
  const rows = await prisma.user.findMany({
    where: FINAL_EXPENSE_APPROVER_WHERE,
    select: { id: true },
  });
  return rows.map((r) => r.id);
}

export async function auditExpense(
  action: AuditAction,
  expenseId: string,
  actor: JWTPayload,
  detail: Record<string, unknown>,
  ip?: string,
): Promise<void> {
  const actorType =
    actor.role === "TECHNICIAN" ? ActorType.TECHNICIAN : ActorType.USER;
  void AuditService.log({
    action,
    entityType: "ExpenseReport",
    entityId: expenseId,
    actorName: actor.name,
    actorType,
    ...auditPerformerFields(actor, actorType),
    detail,
    ipAddress: ip,
  }).catch((err) => console.error(`[audit] ${action} failed:`, err));
}

export function commentAuthorRole(
  actor: JWTPayload,
  orgRoleCode: string | null,
): string {
  if (actor.role === "TECHNICIAN") return "EMPLOYEE";
  if (isAccountsRole(actor, orgRoleCode)) return "ACCOUNTS";
  if (isBranchHeadRole(orgRoleCode)) return "BRANCH_HEAD";
  if (isFinalSuperAdminApprover(actor, orgRoleCode)) return "SUPER_ADMIN";
  return actor.role;
}

export function canWriteExpenseThread(
  expense: {
    submittedByUserId: string | null;
    submittedByTechId: string | null;
    assigneeUserId?: string | null;
    assigneeTechId?: string | null;
    status: ExpenseStatus;
  },
  actor: JWTPayload,
  orgRoleCode: string | null,
): boolean {
  const status = normalizeExpenseStatus(expense.status);
  if (
    status === ExpenseStatus.DRAFT ||
    status === ExpenseStatus.CANCELLED ||
    status === ExpenseStatus.CLOSED
  ) {
    return false;
  }
  if (isSubmitter(expense, actor)) return true;
  if (isCurrentAssignee(expense, actor)) return true;
  if (isFinalSuperAdminApprover(actor, orgRoleCode)) return true;
  if (
    isAccountsRole(actor, orgRoleCode) &&
    (status === ExpenseStatus.PENDING_PAYMENT || status === ExpenseStatus.PAID)
  ) {
    return true;
  }
  return false;
}

export function canUploadAdditionalDocs(
  expense: {
    submittedByUserId: string | null;
    submittedByTechId: string | null;
    assigneeUserId?: string | null;
    assigneeTechId?: string | null;
    status: ExpenseStatus;
  },
  actor: JWTPayload,
  orgRoleCode: string | null,
): boolean {
  return canWriteExpenseThread(expense, actor, orgRoleCode);
}
