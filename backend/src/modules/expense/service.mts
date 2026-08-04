// src/modules/expense/service.mts

import { AppError } from "@/middlewares/error.middleware.mts";
import AuditService from "@/utils/audit.service.mts";
import expenseRepository from "./repository.mts";
import { deleteReceiptFiles } from "@/middlewares/upload.mts";
import type {
  IExpenseReport,
  PaginatedExpenses,
  ApprovalAdminOption,
  ExpenseFilters,
} from "./interface.mts";
import type {
  CreateExpenseDtoType,
  UpdateExpenseDtoType,
  ApproveExpenseDtoType,
  ExpenseListQueryDtoType,
  MyExpenseListQueryDtoType,
} from "./dto.mts";
import type { JWTPayload } from "@/lib/jwt.mts";
import { AuditAction, ActorType } from "@prisma/client.ts";
import {
  resolveBranchFilter,
  resolveCreateBranchId,
  assertUserCanAccessBranch,
} from "@/lib/branch-scope.mts";

// ─── Role helpers ─────────────────────────────────────────────────────────────
//
// Access matrix:
//   LEVEL_1 SUPER_ADMIN → full access: view all, create, edit PENDING, approve/reject, delete PENDING
//   LEVEL_2/3 SUPER_ADMIN → view all (read-only), can CREATE own expenses
//   TECHNICIAN → create own, view own only
//
// Note: "view all" for non-Level-1 admins is intentional — they can see
// the list but cannot mutate approved/rejected records.

function isSuperAdmin(actor: JWTPayload): boolean {
  return actor.role === "SUPER_ADMIN";
}

function isLevel1(actor: JWTPayload): boolean {
  return actor.role === "SUPER_ADMIN" && actor.superAdminLevel === "LEVEL_1";
}

function isTechnician(actor: JWTPayload): boolean {
  return actor.role === "TECHNICIAN";
}

// ─── Service ─────────────────────────────────────────────────────────────────

class ExpenseService {
  // ── Internal helpers ──────────────────────────────────────────────────────

  private async ensureExists(id: string): Promise<IExpenseReport> {
    const expense = await expenseRepository.findById(id);
    if (!expense) throw new AppError("Expense not found", 404);
    return expense;
  }

  /** Resolves the actor type string for audit logs and DB writes */
  private actorType(actor: JWTPayload): ActorType {
    return isTechnician(actor) ? ActorType.TECHNICIAN : ActorType.USER;
  }

  // ── Approval admin options (Level-1 dropdown) ─────────────────────────────
  //
  // Any authenticated user can fetch this list — it is used to populate the
  // "Approval Taken From" dropdown on the expense submission form.
  // An empty array is a valid response when no Level-1 admins exist; the UI
  // should then prompt the user to enter a name manually (OTHER mode).
  //
  async getApprovalAdminOptions(): Promise<ApprovalAdminOption[]> {
    return expenseRepository.findApprovalAdminOptions();
  }

  // ── List all (SUPER_ADMIN of any level) ────────────────────────────────────

  async getAllExpenses(
    query: ExpenseListQueryDtoType,
    actor: JWTPayload,
  ): Promise<PaginatedExpenses> {
    if (!isSuperAdmin(actor)) {
      throw new AppError("Only admins can view all expenses", 403);
    }
    const branchFilter = await resolveBranchFilter(actor, query.branchId);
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
    });
  }

  // ── My expenses (submitter-scoped) ────────────────────────────────────────

  async getMyExpenses(
    query: MyExpenseListQueryDtoType,
    actor: JWTPayload,
  ): Promise<PaginatedExpenses> {
    const type = isTechnician(actor) ? "TECHNICIAN" : "USER";
    const branchFilter = await resolveBranchFilter(actor, query.branchId);
    return expenseRepository.findMyExpenses(actor.id, type, {
      page: query.page,
      limit: query.limit,
      status: query.status,
      category: query.category,
      dateFrom: query.dateFrom,
      dateTo: query.dateTo,
      search: (query as any).search,
      ...("branchId" in branchFilter ? { branchId: branchFilter.branchId } : {}),
    });
  }

  // ── Get by ID ──────────────────────────────────────────────────────────────
  //
  // SUPER_ADMIN (any level) → can see any expense
  // TECHNICIAN              → can only see own submissions

  async getExpenseById(id: string, actor: JWTPayload): Promise<IExpenseReport> {
    const expense = await this.ensureExists(id);

    if (isTechnician(actor) && expense.submittedByTechId !== actor.id) {
      throw new AppError("You do not have access to this expense", 403);
    }
    if (!expense.branchId) {
      throw new AppError("Expense has no branch assigned", 500);
    }
    await assertUserCanAccessBranch(actor, expense.branchId);

    return expense;
  }

  // ── Create ────────────────────────────────────────────────────────────────
  //
  // Any authenticated user (admin of any level or technician) can submit their
  // own expense.  The `approvalTakenFrom` fields are already validated by the
  // DTO; the service just maps them straight to the repository.

  async createExpense(
    dto: CreateExpenseDtoType,
    actor: JWTPayload,
    ip?: string,
  ): Promise<IExpenseReport> {
    const actorType = this.actorType(actor);
    const branchId = await resolveCreateBranchId(actor, dto.branchId);

    const expense = await expenseRepository.create({
      category: dto.category,
      otherCategory: dto.otherCategory,
      spentAt: dto.spentAt,
      amount: dto.amount,
      description: dto.description,
      customerName: dto.customerName,
      poNumber: dto.poNumber,
      receiptUrl: dto.receiptUrl,

      // Pre-approval
      approvalTakenFromType: dto.approvalTakenFromType,
      approvalTakenFromId: dto.approvalTakenFromId,
      approvalTakenFromName: dto.approvalTakenFromName,

      // Submitter
      submittedByActorName: actor.name,
      submittedByActorType: actorType,
      branchId,
      ...(actorType === ActorType.USER
        ? { submittedByUserId: actor.id }
        : { submittedByTechId: actor.id }),
    });

    void AuditService.log({
      action: AuditAction.EXPENSE_CREATED,
      entityType: "ExpenseReport",
      entityId: expense.id,
      actorName: actor.name,
      actorType,
      ...(actorType === ActorType.USER
        ? { performedByUserId: actor.id }
        : { performedByTechId: actor.id }),
      detail: {
        category: expense.category,
        amount: expense.amount,
        approvalTakenFromType: expense.approvalTakenFromType,
      },
      ipAddress: ip,
    }).catch((err) => console.error("[audit] EXPENSE_CREATED failed:", err));

    return expense;
  }

  // ── Update ────────────────────────────────────────────────────────────────
  //
  // Access rules:
  //   - Expense must be PENDING — approved/rejected records are immutable.
  //   - LEVEL_1 admin can edit any PENDING expense.
  //   - LEVEL_2 / LEVEL_3 admins CANNOT edit (read-only after submission).
  //   - Technician can only edit their own PENDING submissions.
  //
  // The `approvalTakenFrom` fields follow the same mutex rules as create;
  // the DTO enforces this at the field level.

  async updateExpense(
    id: string,
    dto: UpdateExpenseDtoType,
    actor: JWTPayload,
    ip?: string,
  ): Promise<IExpenseReport> {
    const existing = await this.ensureExists(id);
    if (!existing.branchId) {
      throw new AppError("Expense has no branch assigned", 500);
    }
    await assertUserCanAccessBranch(actor, existing.branchId);

    if (existing.status !== "PENDING") {
      throw new AppError(
        "Only PENDING expenses can be edited. This expense has already been reviewed.",
        400,
      );
    }

    // LEVEL_2 / LEVEL_3 admins are read-only
    if (isSuperAdmin(actor) && !isLevel1(actor)) {
      throw new AppError("Only Level-1 admins can edit expenses.", 403);
    }

    // Technicians can only edit their own
    if (isTechnician(actor) && existing.submittedByTechId !== actor.id) {
      throw new AppError("You can only edit your own expenses", 403);
    }

    const oldReceiptUrl = existing.receiptUrl;
    const newReceiptUrl = dto.receiptUrl;

    const updated = await expenseRepository.update(id, {
      category: dto.category,
      otherCategory: dto.otherCategory,
      spentAt: dto.spentAt,
      amount: dto.amount,
      description: dto.description,
      customerName: dto.customerName,
      poNumber: dto.poNumber,
      receiptUrl: newReceiptUrl,
      approvalTakenFromType: dto.approvalTakenFromType,
      approvalTakenFromId: dto.approvalTakenFromId,
      approvalTakenFromName: dto.approvalTakenFromName,
    });

    // Clean up old receipts only when new ones are uploaded as replacements
    if (newReceiptUrl && newReceiptUrl.length > 0) {
      deleteReceiptFiles(oldReceiptUrl);
    }

    const actorType = this.actorType(actor);

    void AuditService.log({
      action: AuditAction.EXPENSE_UPDATED,
      entityType: "ExpenseReport",
      entityId: id,
      actorName: actor.name,
      actorType,
      ...(actorType === ActorType.USER
        ? { performedByUserId: actor.id }
        : { performedByTechId: actor.id }),
      detail: { changes: dto },
      ipAddress: ip,
    }).catch((err) => console.error("[audit] EXPENSE_UPDATED failed:", err));

    return updated;
  }

  // ── Approve / Reject ──────────────────────────────────────────────────────
  //
  // Exclusively LEVEL_1 admins.
  // Expense must be in PENDING state — you cannot change a final decision.
  //
  // Note: the Level-1 admin who acts as the system approver MAY OR MAY NOT be
  // the same person recorded in `approvalTakenFrom`.  Both are valid and the
  // business accepts this pattern (verbal pre-approval vs system approval).

  async approveExpense(
    id: string,
    dto: ApproveExpenseDtoType,
    actor: JWTPayload,
    ip?: string,
  ): Promise<IExpenseReport> {
    if (!isLevel1(actor)) {
      throw new AppError(
        "Only Level-1 admins can approve or reject expenses",
        403,
      );
    }

    const existing = await this.ensureExists(id);
    if (!existing.branchId) {
      throw new AppError("Expense has no branch assigned", 500);
    }
    await assertUserCanAccessBranch(actor, existing.branchId);

    if (existing.status !== "PENDING") {
      throw new AppError(
        `Cannot ${dto.status.toLowerCase()} an expense that is already ${existing.status}.`,
        400,
      );
    }

    const updated = await expenseRepository.approve(id, {
      status: dto.status,
      rejectionReason: dto.rejectionReason,
      approvedById: actor.id,
      approvedByName: actor.name,
      approvedAt: new Date(),
    });

    const auditAction =
      dto.status === "APPROVED"
        ? AuditAction.EXPENSE_APPROVED
        : AuditAction.EXPENSE_REJECTED;

    void AuditService.log({
      action: auditAction,
      entityType: "ExpenseReport",
      entityId: id,
      actorName: actor.name,
      actorType: ActorType.USER,
      performedByUserId: actor.id,
      detail: {
        newStatus: dto.status,
        rejectionReason: dto.rejectionReason ?? null,
      },
      ipAddress: ip,
    }).catch((err) => console.error(`[audit] ${auditAction} failed:`, err));

    return updated;
  }

  // ── Delete ────────────────────────────────────────────────────────────────
  //
  // Only LEVEL_1 SUPER_ADMIN can hard-delete.
  // Only PENDING expenses are deletable — approved/rejected records are
  // financial history and must be retained.

  async deleteExpense(
    id: string,
    actor: JWTPayload,
    ip?: string,
  ): Promise<void> {
    if (!isLevel1(actor)) {
      throw new AppError("Only Level-1 admins can delete expenses", 403);
    }

    const existing = await this.ensureExists(id);
    if (!existing.branchId) {
      throw new AppError("Expense has no branch assigned", 500);
    }
    await assertUserCanAccessBranch(actor, existing.branchId);

    if (existing.status !== "PENDING") {
      throw new AppError(
        "Only PENDING expenses can be deleted. Approved/rejected records must be retained.",
        400,
      );
    }

    await expenseRepository.hardDelete(id);

    // Clean up receipt files from disk after successful DB delete
    deleteReceiptFiles(existing.receiptUrl);

    void AuditService.log({
      action: AuditAction.EXPENSE_UPDATED, // reuse until EXPENSE_DELETED is added to enum
      entityType: "ExpenseReport",
      entityId: id,
      actorName: actor.name,
      actorType: ActorType.USER,
      performedByUserId: actor.id,
      detail: {
        action: "HARD_DELETE",
        category: existing.category,
        amount: existing.amount,
      },
      ipAddress: ip,
    }).catch((err) => console.error("[audit] EXPENSE_DELETED failed:", err));
  }

  // ─── Export all expenses ─────────────────────────────────────────────────────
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
    const { branchId: _ignored, ...rest } = filters ?? {};
    return expenseRepository
      .findAll({
        page: 1,
        limit: 999999,
        ...rest,
        ...("branchId" in branchFilter ? { branchId: branchFilter.branchId } : {}),
      })
      .then((result) => result.data);
  }
}

export default new ExpenseService();
