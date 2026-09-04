// src/modules/expense/service.mts

import { AppError } from "@/middlewares/error.middleware.mts";
import expenseRepository from "./repository.mts";
import { deleteReceiptFiles } from "@/middlewares/upload.mts";
import { prisma } from "@/lib/prisma.mts";
import type {
  IExpenseReport,
  PaginatedExpenses,
  ApprovalAdminOption,
  ExpenseAssigneeOption,
  ExpenseFilters,
  ExpensePendingClause,
  ExpenseCommentRow,
  ExpenseAttachmentRow,
  ExpenseStatusHistoryRow,
} from "./interface.mts";
import type {
  CreateExpenseDtoType,
  UpdateExpenseDtoType,
  ExpenseListQueryDtoType,
  MyExpenseListQueryDtoType,
  CreateExpenseCommentDtoType,
  SubmitExpenseDtoType,
  AssigneeSearchQueryDtoType,
  AcceptExpenseDtoType,
  ForwardExpenseDtoType,
  RejectReviewExpenseDtoType,
  FinalApproveExpenseDtoType,
  PaymentCloseExpenseDtoType,
  AssignPaymentExpenseDtoType,
  SendToSaExpenseDtoType,
  CancelCloseExpenseDtoType,
} from "./dto.mts";
import type { JWTPayload } from "@/lib/jwt.mts";
import {
  ActorType,
  AuditAction,
  ExpenseAssignmentAction,
  ExpenseAttachmentKind,
  ExpenseStatus,
  NotificationType,
} from "@prisma/client.ts";
import {
  resolveBranchFilter,
  resolveCreateBranchId,
  assertUserCanAccessBranch,
} from "@/lib/branch-scope.mts";
import {
  auditExpense,
  canEditExpenseActor,
  canPayCloseExpense,
  canUploadAdditionalDocs,
  canWriteExpenseThread,
  commentAuthorRole,
  findFinalApproverUserIds,
  isAccountsRole,
  isCurrentAssignee,
  isEditableStatus,
  isFinalSuperAdminApprover,
  isSubmitter,
  loadActorOrgRoleCode,
  normalizeExpenseStatus,
  notifyAdmins,
  notifyAssignee,
  notifySubmitter,
  PENDING_REVIEW_STATUSES,
  recordAssignmentEvent,
  recordStatusHistory,
  resolveAssigneePerson,
  type AssigneeKind,
} from "./workflow.mts";

function isSuperAdmin(actor: JWTPayload): boolean {
  return actor.role === "SUPER_ADMIN";
}

function isTechnician(actor: JWTPayload): boolean {
  return actor.role === "TECHNICIAN";
}

export interface ExpenseUploadedFile {
  fileName: string;
  filePath: string;
  mimeType?: string | null;
  fileSize?: number | null;
}

class ExpenseService {
  private async ensureExists(
    id: string,
    detail = false,
  ): Promise<IExpenseReport> {
    const expense = await expenseRepository.findById(id, detail);
    if (!expense) throw new AppError("Expense not found", 404);
    return expense;
  }

  private actorType(actor: JWTPayload): ActorType {
    return isTechnician(actor) ? ActorType.TECHNICIAN : ActorType.USER;
  }

  private async assertReadable(
    expense: IExpenseReport,
    actor: JWTPayload,
  ): Promise<void> {
    if (isSubmitter(expense, actor) || isCurrentAssignee(expense, actor)) {
      return;
    }

    const orgRoleCode = await loadActorOrgRoleCode(actor);
    if (isFinalSuperAdminApprover(actor, orgRoleCode)) return;
    if (isAccountsRole(actor, orgRoleCode)) return;

    if (isTechnician(actor)) {
      throw new AppError("You do not have access to this expense", 403);
    }

    if (!expense.branchId) {
      throw new AppError("Expense has no branch assigned", 500);
    }
    await assertUserCanAccessBranch(actor, expense.branchId);
  }

  private async actorContext(actor: JWTPayload): Promise<{
    orgRoleCode: string | null;
    isFinalSa: boolean;
    isAccounts: boolean;
  }> {
    const orgRoleCode = await loadActorOrgRoleCode(actor);
    return {
      orgRoleCode,
      isFinalSa: isFinalSuperAdminApprover(actor, orgRoleCode),
      isAccounts: isAccountsRole(actor, orgRoleCode),
    };
  }

  private async persistComment(
    expense: IExpenseReport,
    actor: JWTPayload,
    orgRoleCode: string | null,
    body: string,
  ): Promise<ExpenseCommentRow> {
    const isTech = actor.role === "TECHNICIAN";
    return prisma.expenseComment.create({
      data: {
        expenseId: expense.id,
        authorName: actor.name,
        authorRole: commentAuthorRole(actor, orgRoleCode),
        body: body.trim(),
        ...(isTech ? { techId: actor.id } : { userId: actor.id }),
      },
    });
  }

  private assertAssigneeActor(expense: IExpenseReport, actor: JWTPayload) {
    if (!isCurrentAssignee(expense, actor)) {
      throw new AppError("Only the current assignee can perform this action", 403);
    }
  }

  private assigneeFields(kind: AssigneeKind, id: string) {
    return kind === "USER"
      ? { assigneeUserId: id, assigneeTechId: null as string | null }
      : { assigneeUserId: null as string | null, assigneeTechId: id };
  }

  private resolveApprovedAmount(
    claimedAmount: number,
    approveMode: "FULL" | "CUSTOM" = "FULL",
    approvedAmountInput?: number | null,
  ): number {
    if (approveMode === "FULL") {
      return claimedAmount;
    }
    if (approvedAmountInput == null) {
      throw new AppError("Enter the approved amount", 400);
    }
    const approvedAmount = Number(approvedAmountInput);
    if (!(approvedAmount > 0)) {
      throw new AppError("Approved amount must be greater than 0", 400);
    }
    if (approvedAmount > claimedAmount) {
      throw new AppError(
        `Approved amount cannot exceed the claimed amount (₹${claimedAmount})`,
        400,
      );
    }
    return approvedAmount;
  }

  private async pendingClausesForActor(
    actor: JWTPayload,
    orgRoleCode: string | null,
    scope: "all" | "mine",
  ): Promise<ExpensePendingClause[] | undefined> {
    const clauses: ExpensePendingClause[] = [];

    if (scope === "mine") {
      clauses.push({ status: ExpenseStatus.DRAFT });
    }

    if (isTechnician(actor)) {
      clauses.push({
        status: PENDING_REVIEW_STATUSES,
        assigneeTechId: actor.id,
      });
    } else if (isSuperAdmin(actor)) {
      clauses.push({
        status: PENDING_REVIEW_STATUSES,
        assigneeUserId: actor.id,
      });
    }

    if (canPayCloseExpense(actor, orgRoleCode)) {
      clauses.push({ status: ExpenseStatus.PENDING_PAYMENT });
    } else if (isSuperAdmin(actor)) {
      // Assigned payment person (admin) who is not SA/Accounts
      clauses.push({
        status: ExpenseStatus.PENDING_PAYMENT,
        assigneeUserId: actor.id,
      });
    }

    return clauses.length ? clauses : undefined;
  }

  async getApprovalAdminOptions(): Promise<ApprovalAdminOption[]> {
    return expenseRepository.findApprovalAdminOptions();
  }

  async searchAssignees(
    query: AssigneeSearchQueryDtoType,
  ): Promise<ExpenseAssigneeOption[]> {
    return expenseRepository.searchAssigneeOptions(query.q, query.limit);
  }

  async getAllExpenses(
    query: ExpenseListQueryDtoType,
    actor: JWTPayload,
  ): Promise<PaginatedExpenses> {
    if (!isSuperAdmin(actor)) {
      throw new AppError("Only admins can view all expenses", 403);
    }
    const branchFilter = await resolveBranchFilter(actor, query.branchId);
    const orgRoleCode = await loadActorOrgRoleCode(actor);
    return expenseRepository.findAll({
      page: query.page,
      limit: query.limit,
      status: query.status,
      category: query.category,
      submittedByUserId: query.submittedByUserId,
      submittedByTechId: query.submittedByTechId,
      submitterType: query.submitterType,
      approvalTakenFromType: query.approvalTakenFromType,
      dateFrom: query.dateFrom,
      dateTo: query.dateTo,
      search: query.search,
      ...("branchId" in branchFilter ? { branchId: branchFilter.branchId } : {}),
      ...(query.pendingMyAction
        ? {
            pendingClauses: await this.pendingClausesForActor(
              actor,
              orgRoleCode,
              "all",
            ),
          }
        : {}),
    });
  }

  async getMyExpenses(
    query: MyExpenseListQueryDtoType,
    actor: JWTPayload,
  ): Promise<PaginatedExpenses> {
    const type = isTechnician(actor) ? "TECHNICIAN" : "USER";
    const orgRoleCode = await loadActorOrgRoleCode(actor);
    // Own submitted + assigned claims are not branch-scoped so filters
    // (status, pending inbox, search) see the full personal set.
    return expenseRepository.findMyExpenses(actor.id, type, {
      page: query.page,
      limit: query.limit,
      status: query.status,
      category: query.category,
      dateFrom: query.dateFrom,
      dateTo: query.dateTo,
      search: query.search,
      ...(query.pendingMyAction
        ? {
            pendingClauses: await this.pendingClausesForActor(
              actor,
              orgRoleCode,
              "mine",
            ),
          }
        : {}),
    });
  }

  async getExpenseById(id: string, actor: JWTPayload): Promise<IExpenseReport> {
    const expense = await this.ensureExists(id, true);
    await this.assertReadable(expense, actor);
    return expense;
  }

  async createExpense(
    dto: CreateExpenseDtoType,
    actor: JWTPayload,
    ip?: string,
  ): Promise<IExpenseReport> {
    const actorType = this.actorType(actor);
    const branchId = await resolveCreateBranchId(actor, dto.branchId);
    const asDraft = dto.asDraft === true;

    let assigneeUserId: string | null = null;
    let assigneeTechId: string | null = null;
    let assigneeLabel: string | null = null;

    if (!asDraft) {
      if (!dto.assigneeType || !dto.assigneeId) {
        throw new AppError("Select the first person to review this expense", 400);
      }
      const person = await resolveAssigneePerson(dto.assigneeType, dto.assigneeId);
      const fields = this.assigneeFields(person.kind, person.id);
      assigneeUserId = fields.assigneeUserId;
      assigneeTechId = fields.assigneeTechId;
      assigneeLabel = person.name;
    }

    const atfType = dto.approvalTakenFromType ?? "OTHER";
    const expense = await expenseRepository.create({
      category: dto.category,
      otherCategory: dto.otherCategory,
      spentAt: dto.spentAt,
      amount: dto.amount,
      description: dto.description,
      customerName: dto.customerName,
      poNumber: dto.poNumber,
      receiptUrl: dto.receiptUrl,
      status: asDraft ? ExpenseStatus.DRAFT : ExpenseStatus.PENDING_ASSIGNEE,
      currentLevel: asDraft ? 0 : 1,
      approvalTakenFromType: atfType,
      approvalTakenFromId: dto.approvalTakenFromId,
      approvalTakenFromName:
        dto.approvalTakenFromName ??
        (atfType === "OTHER" ? "Not specified" : undefined),
      assigneeUserId,
      assigneeTechId,
      submittedByActorName: actor.name,
      submittedByActorType: actorType,
      branchId,
      ...(actorType === ActorType.USER
        ? { submittedByUserId: actor.id }
        : { submittedByTechId: actor.id }),
    });

    await recordStatusHistory({
      expenseId: expense.id,
      fromStatus: null,
      toStatus: expense.status,
      actor,
      note: asDraft ? "Saved as draft" : `Submitted → ${assigneeLabel}`,
    });

    if (!asDraft && (assigneeUserId || assigneeTechId)) {
      await recordAssignmentEvent({
        expenseId: expense.id,
        action: ExpenseAssignmentAction.ASSIGN,
        actor,
        note: `Assigned to ${assigneeLabel}`,
        toUserId: assigneeUserId,
        toTechId: assigneeTechId,
      });
      await notifyAssignee(
        {
          kind: assigneeUserId ? "USER" : "TECHNICIAN",
          id: (assigneeUserId ?? assigneeTechId)!,
        },
        {
          type: NotificationType.EXPENSE_PENDING_APPROVAL,
          title: "Expense assigned to you",
          body: `${actor.name} submitted ${expense.expenseNo} (₹${expense.amount.toLocaleString("en-IN")}) for your review.`,
      entityId: expense.id,
        },
      );
    }

    await auditExpense(
      AuditAction.EXPENSE_CREATED,
      expense.id,
      actor,
      {
        category: expense.category,
        amount: expense.amount,
        status: expense.status,
        expenseNo: expense.expenseNo,
        asDraft,
      },
      ip,
    );

    return this.ensureExists(expense.id, true);
  }

  async updateExpense(
    id: string,
    dto: UpdateExpenseDtoType,
    actor: JWTPayload,
    ip?: string,
  ): Promise<IExpenseReport> {
    const existing = await this.ensureExists(id);
    await this.assertReadable(existing, actor);

    if (!canEditExpenseActor(existing, actor)) {
      if (!isEditableStatus(existing.status)) {
      throw new AppError(
          "Only draft or pending-assignee expenses can be edited.",
        400,
      );
    }
      throw new AppError("You do not have permission to edit this expense", 403);
    }

    const appendedReceipts =
      dto.receiptUrl && dto.receiptUrl.length > 0
        ? [...existing.receiptUrl, ...dto.receiptUrl]
        : undefined;

    let assigneePatch: {
      assigneeUserId?: string | null;
      assigneeTechId?: string | null;
    } = {};
    let assigneeChanged = false;
    let assigneeLabel: string | null = null;

    if (dto.assigneeType && dto.assigneeId) {
      const person = await resolveAssigneePerson(
        dto.assigneeType,
        dto.assigneeId,
      );
      const fields = this.assigneeFields(person.kind, person.id);
      const sameUser =
        (fields.assigneeUserId ?? null) === (existing.assigneeUserId ?? null);
      const sameTech =
        (fields.assigneeTechId ?? null) === (existing.assigneeTechId ?? null);
      if (!sameUser || !sameTech) {
        assigneeChanged = true;
        assigneePatch = fields;
        assigneeLabel = person.name;
      }
    }

    const updated = await expenseRepository.update(id, {
      category: dto.category,
      otherCategory: dto.otherCategory,
      spentAt: dto.spentAt,
      amount: dto.amount,
      description: dto.description,
      customerName: dto.customerName,
      poNumber: dto.poNumber,
      receiptUrl: appendedReceipts,
      approvalTakenFromType: dto.approvalTakenFromType,
      approvalTakenFromId: dto.approvalTakenFromId,
      approvalTakenFromName: dto.approvalTakenFromName,
      ...assigneePatch,
    });

    if (assigneeChanged) {
      const status = normalizeExpenseStatus(existing.status);
      await recordAssignmentEvent({
        expenseId: id,
        action:
          status === ExpenseStatus.DRAFT
            ? ExpenseAssignmentAction.ASSIGN
            : ExpenseAssignmentAction.FORWARD,
        actor,
        note: `Reviewer set to ${assigneeLabel} via edit`,
        fromUserId: existing.assigneeUserId,
        fromTechId: existing.assigneeTechId,
        toUserId: assigneePatch.assigneeUserId ?? null,
        toTechId: assigneePatch.assigneeTechId ?? null,
      });
      if (status === ExpenseStatus.PENDING_ASSIGNEE) {
        await notifyAssignee(
          {
            kind: assigneePatch.assigneeUserId ? "USER" : "TECHNICIAN",
            id: (assigneePatch.assigneeUserId ??
              assigneePatch.assigneeTechId)!,
          },
          {
            type: NotificationType.EXPENSE_PENDING_APPROVAL,
            title: "Expense assigned to you",
            body: `${actor.name} assigned ${existing.expenseNo} for your review.`,
            entityId: id,
          },
        );
      }
    }

    if (dto.receiptUrl?.length) {
      const isTech = actor.role === "TECHNICIAN";
      await prisma.expenseAttachment.createMany({
        data: dto.receiptUrl.map((filePath) => ({
          expenseId: id,
          kind: ExpenseAttachmentKind.ORIGINAL,
          fileName: filePath.replace(/\\/g, "/").split("/").pop() ?? filePath,
          filePath,
          ...(isTech
            ? { uploadedByTechId: actor.id }
            : { uploadedByUserId: actor.id }),
        })),
      });
    }

    await auditExpense(
      AuditAction.EXPENSE_UPDATED,
      id,
      actor,
      { changes: dto },
      ip,
    );

    return this.ensureExists(updated.id, true);
  }

  async submitExpense(
    id: string,
    dto: SubmitExpenseDtoType,
    actor: JWTPayload,
    ip?: string,
  ): Promise<IExpenseReport> {
    const existing = await this.ensureExists(id);
    await this.assertReadable(existing, actor);
    if (!isSubmitter(existing, actor)) {
      throw new AppError("Only the submitter can submit this expense", 403);
    }
    if (normalizeExpenseStatus(existing.status) !== ExpenseStatus.DRAFT) {
      throw new AppError("Only draft expenses can be submitted", 400);
    }

    if (!dto.assigneeType || !dto.assigneeId) {
      throw new AppError("Select the first person to review this expense", 400);
    }
    const person = await resolveAssigneePerson(dto.assigneeType, dto.assigneeId);
    const fields = this.assigneeFields(person.kind, person.id);

    await expenseRepository.approve(id, {
      status: ExpenseStatus.PENDING_ASSIGNEE,
      currentLevel: 1,
      queryTarget: null,
      ...fields,
    });

    await recordStatusHistory({
      expenseId: id,
      fromStatus: existing.status,
      toStatus: ExpenseStatus.PENDING_ASSIGNEE,
      actor,
      note: dto.note ?? `Submitted → ${person.name}`,
    });
    await recordAssignmentEvent({
      expenseId: id,
      action: ExpenseAssignmentAction.ASSIGN,
      actor,
      note: dto.note ?? `Assigned to ${person.name}`,
      toUserId: fields.assigneeUserId,
      toTechId: fields.assigneeTechId,
    });

    await auditExpense(
      AuditAction.EXPENSE_UPDATED,
      id,
      actor,
      { action: "SUBMIT", status: ExpenseStatus.PENDING_ASSIGNEE },
      ip,
    );

    await notifyAssignee(person, {
      type: NotificationType.EXPENSE_PENDING_APPROVAL,
      title: "Expense assigned to you",
      body: `${actor.name} submitted ${existing.expenseNo} for your review.`,
      entityId: id,
    });

    return this.ensureExists(id, true);
  }

  async cancelExpense(
    id: string,
    actor: JWTPayload,
    ip?: string,
  ): Promise<IExpenseReport> {
    const existing = await this.ensureExists(id);
    await this.assertReadable(existing, actor);
    if (!isSubmitter(existing, actor)) {
      throw new AppError("Only the submitter can cancel this expense", 403);
    }
    if (normalizeExpenseStatus(existing.status) !== ExpenseStatus.DRAFT) {
      throw new AppError("Only draft expenses can be cancelled", 400);
    }

    await expenseRepository.approve(id, {
      status: ExpenseStatus.CANCELLED,
      queryTarget: null,
    });
    await recordStatusHistory({
      expenseId: id,
      fromStatus: existing.status,
      toStatus: ExpenseStatus.CANCELLED,
      actor,
      note: "Cancelled",
    });
    await auditExpense(
      AuditAction.EXPENSE_UPDATED,
      id,
      actor,
      { action: "CANCEL" },
      ip,
    );
    return this.ensureExists(id, true);
  }

  async acceptExpense(
    id: string,
    dto: AcceptExpenseDtoType,
    actor: JWTPayload,
    ip?: string,
  ): Promise<IExpenseReport> {
    const existing = await this.ensureExists(id);
    await this.assertReadable(existing, actor);
    if (normalizeExpenseStatus(existing.status) !== ExpenseStatus.PENDING_ASSIGNEE) {
      throw new AppError("Accept is only available while the claim is with an assignee", 400);
    }
    this.assertAssigneeActor(existing, actor);

    const claimedAmount = Number(existing.amount);
    const approveMode = dto.approveMode ?? "FULL";
    const approvedAmount = this.resolveApprovedAmount(
      claimedAmount,
      approveMode,
      dto.approvedAmount,
    );
    const amountNote =
      approvedAmount === claimedAmount
        ? `Full amount ₹${claimedAmount}`
        : `Custom amount ₹${approvedAmount} (claimed ₹${claimedAmount})`;
    const note = dto.note?.trim() || `Approved (${amountNote})`;

    await expenseRepository.approve(id, {
      status: ExpenseStatus.PENDING_ASSIGNEE,
      approvedAmount,
    });

    const { orgRoleCode } = await this.actorContext(actor);
    await recordAssignmentEvent({
      expenseId: id,
      action: ExpenseAssignmentAction.ACCEPT,
      actor,
      note,
      fromUserId: existing.assigneeUserId,
      fromTechId: existing.assigneeTechId,
      toUserId: existing.assigneeUserId,
      toTechId: existing.assigneeTechId,
    });
    await this.persistComment(existing, actor, orgRoleCode, note);
    await auditExpense(
      AuditAction.EXPENSE_UPDATED,
      id,
      actor,
      { action: "ACCEPT", approveMode, approvedAmount, claimedAmount },
      ip,
    );
    await notifySubmitter(existing, {
      type: NotificationType.EXPENSE_COMMENT,
      title: "Expense reviewed",
      body: `${actor.name} approved ${existing.expenseNo} for ₹${approvedAmount}${
        approvedAmount < claimedAmount ? ` (claimed ₹${claimedAmount})` : ""
      }.`,
    });
    return this.ensureExists(id, true);
  }

  async forwardExpense(
    id: string,
    dto: ForwardExpenseDtoType,
    actor: JWTPayload,
    ip?: string,
  ): Promise<IExpenseReport> {
    const existing = await this.ensureExists(id);
    await this.assertReadable(existing, actor);
    if (normalizeExpenseStatus(existing.status) !== ExpenseStatus.PENDING_ASSIGNEE) {
      throw new AppError("Forward is only available while the claim is with an assignee", 400);
    }
    this.assertAssigneeActor(existing, actor);

    const person = await resolveAssigneePerson(dto.assigneeType, dto.assigneeId);
    if (
      (person.kind === "USER" && person.id === existing.assigneeUserId) ||
      (person.kind === "TECHNICIAN" && person.id === existing.assigneeTechId)
    ) {
      throw new AppError("Choose a different person to forward to", 400);
    }

    const fields = this.assigneeFields(person.kind, person.id);
    const note = dto.note?.trim() || `Forwarded to ${person.name}`;

    await expenseRepository.approve(id, {
      status: ExpenseStatus.PENDING_ASSIGNEE,
      ...fields,
    });
    await recordAssignmentEvent({
      expenseId: id,
      action: ExpenseAssignmentAction.FORWARD,
      actor,
      note,
      fromUserId: existing.assigneeUserId,
      fromTechId: existing.assigneeTechId,
      toUserId: fields.assigneeUserId,
      toTechId: fields.assigneeTechId,
    });
    await recordStatusHistory({
      expenseId: id,
      fromStatus: existing.status,
      toStatus: ExpenseStatus.PENDING_ASSIGNEE,
      actor,
      note,
    });

    const { orgRoleCode } = await this.actorContext(actor);
    await this.persistComment(existing, actor, orgRoleCode, note);
    await auditExpense(
      AuditAction.EXPENSE_UPDATED,
      id,
      actor,
      { action: "FORWARD", to: person },
      ip,
    );
    await notifyAssignee(person, {
      type: NotificationType.EXPENSE_PENDING_APPROVAL,
      title: "Expense forwarded to you",
      body: `${actor.name} forwarded ${existing.expenseNo} to you.`,
      entityId: id,
    });

    return this.ensureExists(id, true);
  }

  async rejectReviewExpense(
    id: string,
    dto: RejectReviewExpenseDtoType,
    actor: JWTPayload,
    ip?: string,
  ): Promise<IExpenseReport> {
    const existing = await this.ensureExists(id);
    await this.assertReadable(existing, actor);
    if (normalizeExpenseStatus(existing.status) !== ExpenseStatus.PENDING_ASSIGNEE) {
      throw new AppError("Reject is only available while the claim is with an assignee", 400);
    }
    this.assertAssigneeActor(existing, actor);

    const reason = dto.rejectionReason.trim();
    await expenseRepository.approve(id, {
      status: ExpenseStatus.REJECTED,
      rejectionReason: reason,
      queryTarget: null,
      assigneeUserId: null,
      assigneeTechId: null,
      approvedById: null,
      approvedByName: null,
      approvedAt: null,
    });
    await recordAssignmentEvent({
      expenseId: id,
      action: ExpenseAssignmentAction.REJECT,
      actor,
      note: reason,
      fromUserId: existing.assigneeUserId,
      fromTechId: existing.assigneeTechId,
    });
    await recordStatusHistory({
      expenseId: id,
      fromStatus: existing.status,
      toStatus: ExpenseStatus.REJECTED,
      actor,
      note: reason,
    });

    const { orgRoleCode } = await this.actorContext(actor);
    await this.persistComment(existing, actor, orgRoleCode, reason);
    await auditExpense(
      AuditAction.EXPENSE_REJECTED,
      id,
      actor,
      { rejectionReason: reason },
      ip,
    );
    await notifySubmitter(existing, {
      type: NotificationType.EXPENSE_REJECTED,
      title: "Expense rejected",
      body: `${existing.expenseNo} was rejected: ${reason}`,
    });

    return this.ensureExists(id, true);
  }

  async finalApproveExpense(
    id: string,
    dto: FinalApproveExpenseDtoType,
    actor: JWTPayload,
    ip?: string,
  ): Promise<IExpenseReport> {
    if (!isFinalSuperAdminApprover(actor)) {
      throw new AppError("Only a System Admin can final-approve an expense", 403);
    }
    const existing = await this.ensureExists(id);
    await this.assertReadable(existing, actor);
    if (normalizeExpenseStatus(existing.status) !== ExpenseStatus.PENDING_ASSIGNEE) {
      throw new AppError(
        "Final approve is only available while the claim is with an assignee",
        400,
      );
    }
    // System Admin may final-approve even if not the current assignee (oversight).
    // Assignees who are not System Admin cannot use this path.

    const claimedAmount = Number(existing.amount);
    const approveMode = dto.approveMode ?? "FULL";
    const approvedAmount = this.resolveApprovedAmount(
      claimedAmount,
      approveMode,
      dto.approvedAmount,
    );

    const paymentRoute = dto.paymentRoute;
    let assigneeFields: {
      assigneeUserId: string | null;
      assigneeTechId: string | null;
    } = { assigneeUserId: null, assigneeTechId: null };
    let person: Awaited<ReturnType<typeof resolveAssigneePerson>> | null = null;

    if (dto.assigneeType && dto.assigneeId) {
      person = await resolveAssigneePerson(dto.assigneeType, dto.assigneeId);
      if (person.kind !== "USER") {
        throw new AppError(
          "Payment must be assigned to an admin user (not a technician)",
          400,
        );
      }
      assigneeFields = this.assigneeFields(person.kind, person.id);
    } else if (paymentRoute === "ASSIGN") {
      throw new AppError("Select a person to send for payment", 400);
    }

    const amountNote =
      approvedAmount === claimedAmount
        ? `Full amount ₹${claimedAmount}`
        : `Custom amount ₹${approvedAmount} (claimed ₹${claimedAmount})`;

    const note =
      dto.note?.trim() ||
      (person
        ? paymentRoute === "SELF"
          ? `Final approved (${amountNote}) — System Admin may pay, also assigned to ${person.name}`
          : `Final approved (${amountNote}) — sent to ${person.name} for payment`
        : `Final approved (${amountNote}) — System Admin will record payment`);

    await expenseRepository.approve(id, {
      status: ExpenseStatus.PENDING_PAYMENT,
      queryTarget: null,
      ...assigneeFields,
      approvedById: actor.id,
      approvedByName: actor.name,
      approvedAt: new Date(),
      approvedAmount,
      rejectionReason: null,
    });
    await recordAssignmentEvent({
      expenseId: id,
      action: ExpenseAssignmentAction.FINAL_APPROVE,
      actor,
      note,
      fromUserId: existing.assigneeUserId,
      fromTechId: existing.assigneeTechId,
      toUserId: assigneeFields.assigneeUserId,
      toTechId: assigneeFields.assigneeTechId,
    });
    await recordStatusHistory({
      expenseId: id,
      fromStatus: existing.status,
      toStatus: ExpenseStatus.PENDING_PAYMENT,
      actor,
      note,
    });

    const { orgRoleCode } = await this.actorContext(actor);
    await this.persistComment(existing, actor, orgRoleCode, note);
    await auditExpense(
      AuditAction.EXPENSE_APPROVED,
      id,
      actor,
      {
        next: ExpenseStatus.PENDING_PAYMENT,
        paymentRoute,
        approveMode,
        approvedAmount,
        claimedAmount,
        ...(person ? { paymentAssignee: person } : {}),
      },
      ip,
    );
    await notifySubmitter(existing, {
      type: NotificationType.EXPENSE_APPROVED,
      title: "Expense approved — pending payment",
      body: person
        ? paymentRoute === "SELF"
          ? `${existing.expenseNo} was final-approved for ₹${approvedAmount}. System Admin may pay, or ${person.name} can Pay / Close.`
          : `${existing.expenseNo} was final-approved for ₹${approvedAmount} and sent to ${person.name} for payment.`
        : `${existing.expenseNo} was final-approved for ₹${approvedAmount}. Payment will be recorded by System Admin.`,
    });

    if (person) {
      await notifyAssignee(person, {
        type: NotificationType.EXPENSE_PENDING_APPROVAL,
        title: "Expense ready for payment",
        body: `${actor.name} final-approved ${existing.expenseNo}. Please Pay / Close with the bank tracking ID.`,
      entityId: id,
      });
    }

    return this.ensureExists(id, true);
  }

  async assignPaymentExpense(
    id: string,
    dto: AssignPaymentExpenseDtoType,
    actor: JWTPayload,
    ip?: string,
  ): Promise<IExpenseReport> {
    if (!isFinalSuperAdminApprover(actor)) {
      throw new AppError(
        "Only a System Admin can assign someone for payment",
        403,
      );
    }
    const existing = await this.ensureExists(id);
    await this.assertReadable(existing, actor);
    if (normalizeExpenseStatus(existing.status) !== ExpenseStatus.PENDING_PAYMENT) {
      throw new AppError(
        "Assign for payment is only available while the claim is pending payment",
        400,
      );
    }

    const person = await resolveAssigneePerson(dto.assigneeType, dto.assigneeId);
    if (person.kind !== "USER") {
      throw new AppError(
        "Payment must be assigned to an admin user (not a technician)",
        400,
      );
    }
    if (person.id === existing.assigneeUserId) {
      throw new AppError("That person is already assigned for payment", 400);
    }

    const fields = this.assigneeFields(person.kind, person.id);
    const note = dto.note?.trim() || `Assigned ${person.name} for payment`;

    await expenseRepository.approve(id, {
      status: ExpenseStatus.PENDING_PAYMENT,
      ...fields,
    });
    await recordAssignmentEvent({
      expenseId: id,
      action: ExpenseAssignmentAction.ASSIGN,
      actor,
      note,
      fromUserId: existing.assigneeUserId,
      fromTechId: existing.assigneeTechId,
      toUserId: fields.assigneeUserId,
      toTechId: fields.assigneeTechId,
    });
    await recordStatusHistory({
      expenseId: id,
      fromStatus: existing.status,
      toStatus: ExpenseStatus.PENDING_PAYMENT,
      actor,
      note,
    });

    const { orgRoleCode } = await this.actorContext(actor);
    await this.persistComment(existing, actor, orgRoleCode, note);
    await auditExpense(
      AuditAction.EXPENSE_UPDATED,
      id,
      actor,
      { action: "ASSIGN_PAYMENT", to: person },
      ip,
    );
    await notifyAssignee(person, {
      type: NotificationType.EXPENSE_PENDING_APPROVAL,
      title: "Expense ready for payment",
      body: `${actor.name} assigned ${existing.expenseNo} to you for payment. Please Pay / Close with the bank tracking ID.`,
      entityId: id,
    });

    return this.ensureExists(id, true);
  }

  async paymentCloseExpense(
    id: string,
    dto: PaymentCloseExpenseDtoType,
    actor: JWTPayload,
    ip?: string,
  ): Promise<IExpenseReport> {
    const { orgRoleCode } = await this.actorContext(actor);
    const existing = await this.ensureExists(id);
    await this.assertReadable(existing, actor);
    if (!canPayCloseExpense(actor, orgRoleCode, existing)) {
        throw new AppError(
        "Only System Admin, Accounts, or the assigned payment admin can pay-close an expense",
        403,
      );
    }
    if (normalizeExpenseStatus(existing.status) !== ExpenseStatus.PENDING_PAYMENT) {
      throw new AppError("Pay-close is only available in Pending payment", 400);
    }

    const claimedAmount = Number(existing.amount);
    const approvedCeiling =
      existing.approvedAmount != null
        ? Number(existing.approvedAmount)
        : claimedAmount;
    if (Number(dto.paidAmount) > approvedCeiling) {
      throw new AppError(
        `Paid amount cannot exceed the approved amount (₹${approvedCeiling})`,
        400,
      );
    }

    const note =
      dto.paymentNote?.trim() ||
      `Paid via ${dto.paymentMethod} · txn ${dto.paymentRef}`;

    await expenseRepository.approve(id, {
      status: ExpenseStatus.PAID,
      assigneeUserId: null,
      assigneeTechId: null,
      paymentRef: dto.paymentRef.trim(),
      paidAt: dto.paidAt,
      paidAmount: dto.paidAmount,
      paymentMethod: dto.paymentMethod,
      paymentNote: dto.paymentNote?.trim() ?? null,
      // paidById is a User FK
      paidById: actor.id,
      paidByName: actor.name,
    });
    await recordAssignmentEvent({
      expenseId: id,
      action: ExpenseAssignmentAction.PAYMENT_CLOSE,
      actor,
      note: `Txn ${dto.paymentRef.trim()} · ₹${dto.paidAmount}`,
      fromUserId: existing.assigneeUserId,
      fromTechId: existing.assigneeTechId,
    });
    await recordStatusHistory({
      expenseId: id,
      fromStatus: existing.status,
      toStatus: ExpenseStatus.PAID,
      actor,
      note,
    });
    await this.persistComment(existing, actor, orgRoleCode, note);
    await auditExpense(
      AuditAction.EXPENSE_UPDATED,
      id,
      actor,
      {
        action: "PAYMENT_CLOSE",
        paymentRef: dto.paymentRef,
        paidAmount: dto.paidAmount,
      },
      ip,
    );
    await notifySubmitter(existing, {
      type: NotificationType.EXPENSE_APPROVED,
      title: "Expense paid",
      body: `${existing.expenseNo} was paid. Tracking ID: ${dto.paymentRef.trim()}`,
    });

    return this.ensureExists(id, true);
  }

  async sendToSaExpense(
    id: string,
    dto: SendToSaExpenseDtoType,
    actor: JWTPayload,
    ip?: string,
  ): Promise<IExpenseReport> {
    const { orgRoleCode } = await this.actorContext(actor);
    if (!isAccountsRole(actor, orgRoleCode)) {
      throw new AppError("Only Accounts can send a payment claim to System Admin", 403);
    }
    const existing = await this.ensureExists(id);
    await this.assertReadable(existing, actor);
    if (normalizeExpenseStatus(existing.status) !== ExpenseStatus.PENDING_PAYMENT) {
      throw new AppError("Send to System Admin is only available in Pending payment", 400);
    }

    const sas = await findFinalApproverUserIds();
    if (!sas.length) {
      throw new AppError("No System Admin is available", 400);
    }
    const note = dto.note?.trim() || "Sent to System Admin for payment handling";

    // Stay in PENDING_PAYMENT — final approve already happened; SA should pay or re-assign.
    await expenseRepository.approve(id, {
      status: ExpenseStatus.PENDING_PAYMENT,
      assigneeUserId: null,
      assigneeTechId: null,
    });
    await recordAssignmentEvent({
      expenseId: id,
      action: ExpenseAssignmentAction.SEND_TO_SA,
      actor,
      note,
      fromUserId: existing.assigneeUserId,
      fromTechId: existing.assigneeTechId,
    });
    await recordStatusHistory({
      expenseId: id,
      fromStatus: existing.status,
      toStatus: ExpenseStatus.PENDING_PAYMENT,
      actor,
      note,
    });
    await this.persistComment(existing, actor, orgRoleCode, note);
    await auditExpense(
      AuditAction.EXPENSE_UPDATED,
      id,
      actor,
      { action: "SEND_TO_SA" },
      ip,
    );
    await notifyAdmins(sas, {
      type: NotificationType.EXPENSE_PENDING_APPROVAL,
      title: "Expense needs System Admin for payment",
      body: `${actor.name} sent ${existing.expenseNo} to System Admin. Pay / Close or assign someone for payment.`,
      entityId: id,
    });

    return this.ensureExists(id, true);
  }

  async cancelCloseExpense(
    id: string,
    dto: CancelCloseExpenseDtoType,
    actor: JWTPayload,
    ip?: string,
  ): Promise<IExpenseReport> {
    if (!isFinalSuperAdminApprover(actor)) {
      throw new AppError("Only a System Admin can cancel/close an expense", 403);
    }
    const existing = await this.ensureExists(id);
    await this.assertReadable(existing, actor);
    const status = normalizeExpenseStatus(existing.status);
    if (status === ExpenseStatus.PAID || status === ExpenseStatus.CLOSED) {
      throw new AppError("This expense is already closed", 400);
    }
    if (status === ExpenseStatus.DRAFT || status === ExpenseStatus.CANCELLED) {
      throw new AppError("Cannot cancel-close a draft or cancelled expense", 400);
    }

    const reason = dto.closeReason.trim();
    await expenseRepository.approve(id, {
      status: ExpenseStatus.CLOSED,
      closeReason: reason,
      closedAt: new Date(),
      closedById: actor.id,
      closedByName: actor.name,
      assigneeUserId: null,
      assigneeTechId: null,
    });
    await recordAssignmentEvent({
      expenseId: id,
      action: ExpenseAssignmentAction.CANCEL_CLOSE,
      actor,
      note: reason,
      fromUserId: existing.assigneeUserId,
      fromTechId: existing.assigneeTechId,
    });
    await recordStatusHistory({
      expenseId: id,
      fromStatus: existing.status,
      toStatus: ExpenseStatus.CLOSED,
      actor,
      note: reason,
    });

    const { orgRoleCode } = await this.actorContext(actor);
    await this.persistComment(existing, actor, orgRoleCode, reason);
    await auditExpense(
      AuditAction.EXPENSE_UPDATED,
      id,
      actor,
      { action: "CANCEL_CLOSE", reason },
      ip,
    );
    await notifySubmitter(existing, {
      type: NotificationType.EXPENSE_REJECTED,
      title: "Expense closed",
      body: `${existing.expenseNo} was closed by System Admin: ${reason}`,
    });

    return this.ensureExists(id, true);
  }

  async deleteExpense(
    id: string,
    actor: JWTPayload,
    ip?: string,
  ): Promise<void> {
    if (!isFinalSuperAdminApprover(actor)) {
      throw new AppError("Only a System Admin can delete expenses", 403);
    }

    const existing = await this.ensureExists(id);
    await this.assertReadable(existing, actor);

    if (normalizeExpenseStatus(existing.status) !== ExpenseStatus.DRAFT) {
      throw new AppError(
        "Only draft expenses can be deleted. Closed records must be retained.",
        400,
      );
    }

    await expenseRepository.hardDelete(id);
    deleteReceiptFiles(existing.receiptUrl);

    await auditExpense(
      AuditAction.EXPENSE_UPDATED,
      id,
      actor,
      {
        action: "HARD_DELETE",
        category: existing.category,
        amount: existing.amount,
      },
      ip,
    );
  }

  async exportAllExpenses(
    filters: Omit<ExpenseFilters, "page" | "limit"> | undefined,
    actor: JWTPayload,
  ): Promise<IExpenseReport[]> {
    if (!isSuperAdmin(actor)) {
      throw new AppError("Only admins can export expenses", 403);
    }
    const rawBranchId =
      typeof filters?.branchId === "string" ? filters.branchId : undefined;
    const branchFilter = await resolveBranchFilter(actor, rawBranchId);
    const orgRoleCode = await loadActorOrgRoleCode(actor);
    const pendingMyAction = Boolean(
      (filters as ExpenseFilters & { pendingMyAction?: boolean })
        ?.pendingMyAction,
    );
    const { branchId: _ignored, ...rest } = filters ?? {};
    delete (rest as { pendingMyAction?: boolean }).pendingMyAction;
    return expenseRepository
      .findAll({
        page: 1,
        limit: 999999,
        ...rest,
        ...("branchId" in branchFilter ? { branchId: branchFilter.branchId } : {}),
        ...(pendingMyAction
          ? {
              pendingClauses: await this.pendingClausesForActor(
                actor,
                orgRoleCode,
                "all",
              ),
            }
          : {}),
      })
      .then((result) => result.data);
  }

  async listComments(
    id: string,
    actor: JWTPayload,
  ): Promise<ExpenseCommentRow[]> {
    const expense = await this.ensureExists(id, true);
    await this.assertReadable(expense, actor);
    return expense.comments ?? [];
  }

  async addComment(
    id: string,
    dto: CreateExpenseCommentDtoType,
    actor: JWTPayload,
    ip?: string,
  ): Promise<ExpenseCommentRow> {
    const expense = await this.ensureExists(id);
    await this.assertReadable(expense, actor);
    const { orgRoleCode } = await this.actorContext(actor);
    if (!canWriteExpenseThread(expense, actor, orgRoleCode)) {
      throw new AppError("You cannot write on this expense thread", 403);
    }

    const comment = await this.persistComment(
      expense,
      actor,
      orgRoleCode,
      dto.body,
    );

    await auditExpense(
      AuditAction.EXPENSE_COMMENT_ADDED,
      id,
      actor,
      { commentId: comment.id },
      ip,
    );

    if (isSubmitter(expense, actor)) {
      if (expense.assigneeUserId) {
        await notifyAdmins([expense.assigneeUserId], {
          type: NotificationType.EXPENSE_COMMENT,
          title: "New expense message",
          body: `${actor.name}: ${dto.body.slice(0, 140)}`,
          entityId: id,
        });
      } else if (expense.assigneeTechId) {
        await notifyAssignee(
          { kind: "TECHNICIAN", id: expense.assigneeTechId },
          {
            type: NotificationType.EXPENSE_COMMENT,
            title: "New expense message",
            body: `${actor.name}: ${dto.body.slice(0, 140)}`,
            entityId: id,
          },
        );
      }
    } else {
      await notifySubmitter(expense, {
        type: NotificationType.EXPENSE_COMMENT,
        title: "New expense message",
        body: `${actor.name}: ${dto.body.slice(0, 140)}`,
      });
    }

    return comment;
  }

  async listAttachments(
    id: string,
    actor: JWTPayload,
  ): Promise<ExpenseAttachmentRow[]> {
    const expense = await this.ensureExists(id, true);
    await this.assertReadable(expense, actor);
    return expense.attachments ?? [];
  }

  async listHistory(
    id: string,
    actor: JWTPayload,
  ): Promise<ExpenseStatusHistoryRow[]> {
    const expense = await this.ensureExists(id, true);
    await this.assertReadable(expense, actor);
    return expense.statusHistory ?? [];
  }

  async addAttachments(
    id: string,
    files: ExpenseUploadedFile[],
    actor: JWTPayload,
    options?: { commentId?: string },
    ip?: string,
  ): Promise<ExpenseAttachmentRow[]> {
    if (!files.length) {
      throw new AppError("No file uploaded", 400);
    }
    const expense = await this.ensureExists(id);
    await this.assertReadable(expense, actor);
    const { orgRoleCode } = await this.actorContext(actor);
    if (!canUploadAdditionalDocs(expense, actor, orgRoleCode)) {
      throw new AppError("You cannot upload documents to this expense", 403);
    }

    if (options?.commentId) {
      const comment = await prisma.expenseComment.findFirst({
        where: { id: options.commentId, expenseId: id },
        select: { id: true },
      });
      if (!comment) throw new AppError("Comment not found on this expense", 404);
    }

    const isTech = actor.role === "TECHNICIAN";
    const created = await prisma.$transaction(
      files.map((file) =>
        prisma.expenseAttachment.create({
          data: {
            expenseId: id,
            commentId: options?.commentId ?? null,
            kind: ExpenseAttachmentKind.ADDITIONAL,
            fileName: file.fileName,
            filePath: file.filePath,
            mimeType: file.mimeType ?? null,
            fileSize: file.fileSize ?? null,
            ...(isTech
              ? { uploadedByTechId: actor.id }
              : { uploadedByUserId: actor.id }),
          },
        }),
      ),
    );

    if (isSubmitter(expense, actor) && expense.assigneeUserId) {
      await notifyAdmins([expense.assigneeUserId], {
        type: NotificationType.EXPENSE_COMMENT,
        title: "Expense document uploaded",
        body: `${actor.name} added a document to an expense.`,
        entityId: id,
      });
    } else if (!isSubmitter(expense, actor)) {
      await notifySubmitter(expense, {
        type: NotificationType.EXPENSE_COMMENT,
        title: "Expense document uploaded",
        body: `${actor.name} added a document to your expense.`,
      });
    }

    await auditExpense(
      AuditAction.EXPENSE_UPDATED,
      id,
      actor,
      {
        action: "ATTACHMENT_ADDED",
        attachmentIds: created.map((c) => c.id),
      },
      ip,
    );

    return created;
  }
}

export default new ExpenseService();
