// src/modules/expense/interface.mts

import type {
  ExpenseCategory,
  ExpenseStatus,
  ActorType,
  ApprovalTakenFromType,
} from "@prisma/client.ts";

// ─── Core entity ──────────────────────────────────────────────────────────────

export interface IExpenseReport {
  id: string;

  category: ExpenseCategory;
  otherCategory: string | null;
  spentAt: Date;
  amount: number;
  description: string | null;
  branchId: string;

  // Logistics-only
  customerName: string | null;
  poNumber: string | null;

  // Receipts — array of relative paths
  receiptUrl: string[];

  // ── Pre-approval (Approval Taken From) ───────────────────────────────────
  //
  // Captures who verbally / physically approved the expense BEFORE submission.
  // This is NOT the system final approver.
  //
  // ADMIN → approvalTakenFromId is set, approvalTakenFromName is null
  // OTHER → approvalTakenFromName is set, approvalTakenFromId is null
  approvalTakenFromType: ApprovalTakenFromType;
  approvalTakenFromId: string | null;
  approvalTakenFromName: string | null;
  approvalTakenFrom: {
    id: string;
    name: string;
    superAdminLevel: string;
  } | null;

  // ── Final system approval ─────────────────────────────────────────────────
  status: ExpenseStatus;
  rejectionReason: string | null;
  approvedById: string | null;
  approvedByName: string | null;
  approvedAt: Date | null;
  approver: { id: string; name: string; superAdminLevel: string } | null;

  // ── Submitter — exactly one set ───────────────────────────────────────────
  submittedByUserId: string | null;
  submittedByTechId: string | null;
  submittedByActorName: string;
  submittedByActorType: ActorType;
  submitter:
    | { id: string; name: string; role: string } // User
    | { id: string; fullName: string; role: string } // Technician
    | null;

  createdAt: Date;
  updatedAt: Date;
}

// ─── Repository data shapes ───────────────────────────────────────────────────

export interface CreateExpenseData {
  category: ExpenseCategory;
  otherCategory?: string;
  spentAt: Date;
  amount: number;
  description?: string;
  customerName?: string;
  poNumber?: string;
  receiptUrl: string[];

  // Pre-approval
  approvalTakenFromType: ApprovalTakenFromType;
  approvalTakenFromId?: string; // set only when type = ADMIN
  approvalTakenFromName?: string; // set only when type = OTHER

  // Submitter
  submittedByActorName: string;
  submittedByActorType: ActorType;
  submittedByUserId?: string;
  submittedByTechId?: string;
  branchId: string;
}

export interface UpdateExpenseData {
  category?: ExpenseCategory;
  otherCategory?: string | null;
  spentAt?: Date;
  amount?: number;
  description?: string | null;
  customerName?: string | null;
  poNumber?: string | null;
  receiptUrl?: string[];

  // Pre-approval — both optional on update; validated at service layer
  approvalTakenFromType?: ApprovalTakenFromType;
  approvalTakenFromId?: string | null;
  approvalTakenFromName?: string | null;
}

export interface ApproveExpenseData {
  status: "APPROVED" | "REJECTED";
  rejectionReason?: string;
  approvedById: string;
  approvedByName: string;
  approvedAt: Date;
}

// ─── Filters ─────────────────────────────────────────────────────────────────

export interface ExpenseFilters {
  page: number;
  limit: number;
  status?: ExpenseStatus;
  category?: ExpenseCategory;
  submittedByUserId?: string;
  submittedByTechId?: string;
  submitterType?: "USER" | "TECHNICIAN";
  approvalTakenFromType?: ApprovalTakenFromType;
  dateFrom?: Date;
  dateTo?: Date;
  search?: string;
  branchId?: string | { in: string[] };
}

// ─── Paginated result ─────────────────────────────────────────────────────────

export interface PaginatedExpenses {
  data: IExpenseReport[];
  meta: { total: number; page: number; limit: number; totalPages: number };
}

// ─── Approval option (Level-1 admin dropdown) ─────────────────────────────────

export interface ApprovalAdminOption {
  id: string;
  name: string;
  email: string;
  superAdminLevel: string;
}

// ─── Repository contract ──────────────────────────────────────────────────────

export interface IExpenseRepository {
  findAll(filters: ExpenseFilters): Promise<PaginatedExpenses>;
  findById(id: string): Promise<IExpenseReport | null>;
  findMyExpenses(
    actorId: string,
    actorType: "USER" | "TECHNICIAN",
    filters: ExpenseFilters,
  ): Promise<PaginatedExpenses>;
  create(data: CreateExpenseData): Promise<IExpenseReport>;
  update(id: string, data: UpdateExpenseData): Promise<IExpenseReport>;
  approve(id: string, data: ApproveExpenseData): Promise<IExpenseReport>;
  hardDelete(id: string): Promise<void>;
  findApprovalAdminOptions(): Promise<ApprovalAdminOption[]>;
}
