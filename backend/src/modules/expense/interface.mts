// src/modules/expense/interface.mts

import type {
  ExpenseCategory,
  ExpenseStatus,
  ActorType,
  ApprovalTakenFromType,
  ExpenseQueryTarget,
  ExpenseAttachmentKind,
  ExpensePaymentMethod,
  ExpenseAssignmentAction,
} from "@prisma/client.ts";

export interface ExpenseStatusHistoryRow {
  id: string;
  fromStatus: ExpenseStatus | null;
  toStatus: ExpenseStatus;
  changedByUserId: string | null;
  changedByTechId: string | null;
  changedByName: string | null;
  note: string | null;
  createdAt: Date;
}

export interface ExpenseAssignmentEventRow {
  id: string;
  action: ExpenseAssignmentAction;
  note: string | null;
  actorUserId: string | null;
  actorTechId: string | null;
  actorName: string | null;
  fromUserId: string | null;
  fromTechId: string | null;
  toUserId: string | null;
  toTechId: string | null;
  createdAt: Date;
  toUser?: { id: string; name: string } | null;
  toTech?: { id: string; fullName: string } | null;
  fromUser?: { id: string; name: string } | null;
  fromTech?: { id: string; fullName: string } | null;
}

export interface ExpenseCommentRow {
  id: string;
  userId: string | null;
  techId: string | null;
  authorName: string | null;
  authorRole: string | null;
  body: string;
  createdAt: Date;
  attachments?: ExpenseAttachmentRow[];
}

export interface ExpenseAttachmentRow {
  id: string;
  commentId: string | null;
  kind: ExpenseAttachmentKind;
  fileName: string;
  filePath: string;
  mimeType: string | null;
  fileSize: number | null;
  uploadedByUserId: string | null;
  uploadedByTechId: string | null;
  createdAt: Date;
}

export interface IExpenseReport {
  id: string;
  expenseNo: string;

  category: ExpenseCategory;
  otherCategory: string | null;
  spentAt: Date;
  amount: number;
  approvedAmount: number | null;
  description: string | null;
  branchId: string;

  customerName: string | null;
  poNumber: string | null;

  receiptUrl: string[];

  approvalTakenFromType: ApprovalTakenFromType;
  approvalTakenFromId: string | null;
  approvalTakenFromName: string | null;
  approvalTakenFrom: {
    id: string;
    name: string;
    superAdminLevel: string;
  } | null;

  status: ExpenseStatus;
  queryTarget: ExpenseQueryTarget | null;
  currentLevel: number;
  rejectionReason: string | null;

  assigneeUserId: string | null;
  assigneeTechId: string | null;
  assigneeUser: { id: string; name: string; role: string } | null;
  assigneeTech: { id: string; fullName: string; role: string } | null;

  approvedById: string | null;
  approvedByName: string | null;
  approvedAt: Date | null;
  approver: { id: string; name: string; superAdminLevel: string } | null;

  paymentRef: string | null;
  paidAt: Date | null;
  paidAmount: number | null;
  paymentMethod: ExpensePaymentMethod | null;
  paymentNote: string | null;
  paidById: string | null;
  paidByName: string | null;

  closedAt: Date | null;
  closedById: string | null;
  closedByName: string | null;
  closeReason: string | null;

  submittedByUserId: string | null;
  submittedByTechId: string | null;
  submittedByActorName: string;
  submittedByActorType: ActorType;
  submitter:
    | { id: string; name: string; role: string }
    | { id: string; fullName: string; role: string }
    | null;

  statusHistory?: ExpenseStatusHistoryRow[];
  assignmentEvents?: ExpenseAssignmentEventRow[];
  comments?: ExpenseCommentRow[];
  attachments?: ExpenseAttachmentRow[];

  createdAt: Date;
  updatedAt: Date;
}

export interface CreateExpenseData {
  expenseNo?: string;
  category: ExpenseCategory;
  otherCategory?: string;
  spentAt: Date;
  amount: number;
  description?: string;
  customerName?: string;
  poNumber?: string;
  receiptUrl: string[];
  status?: ExpenseStatus;
  currentLevel?: number;
  queryTarget?: ExpenseQueryTarget | null;

  approvalTakenFromType: ApprovalTakenFromType;
  approvalTakenFromId?: string;
  approvalTakenFromName?: string;

  assigneeUserId?: string | null;
  assigneeTechId?: string | null;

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
  status?: ExpenseStatus;
  currentLevel?: number;
  queryTarget?: ExpenseQueryTarget | null;
  rejectionReason?: string | null;
  approvedById?: string | null;
  approvedByName?: string | null;
  approvedAt?: Date | null;
  approvedAmount?: number | null;

  assigneeUserId?: string | null;
  assigneeTechId?: string | null;

  paymentRef?: string | null;
  paidAt?: Date | null;
  paidAmount?: number | null;
  paymentMethod?: ExpensePaymentMethod | null;
  paymentNote?: string | null;
  paidById?: string | null;
  paidByName?: string | null;

  closedAt?: Date | null;
  closedById?: string | null;
  closedByName?: string | null;
  closeReason?: string | null;

  approvalTakenFromType?: ApprovalTakenFromType;
  approvalTakenFromId?: string | null;
  approvalTakenFromName?: string | null;
}

export interface ApproveExpenseData {
  status: ExpenseStatus;
  rejectionReason?: string | null;
  queryTarget?: ExpenseQueryTarget | null;
  currentLevel?: number;
  approvedById?: string | null;
  approvedByName?: string | null;
  approvedAt?: Date | null;
  approvedAmount?: number | null;
  assigneeUserId?: string | null;
  assigneeTechId?: string | null;
  paymentRef?: string | null;
  paidAt?: Date | null;
  paidAmount?: number | null;
  paymentMethod?: ExpensePaymentMethod | null;
  paymentNote?: string | null;
  paidById?: string | null;
  paidByName?: string | null;
  closedAt?: Date | null;
  closedById?: string | null;
  closedByName?: string | null;
  closeReason?: string | null;
}

export interface ExpensePendingClause {
  status: ExpenseStatus | ExpenseStatus[];
  queryTarget?: ExpenseQueryTarget;
  approvalTakenFromId?: string | null;
  branchId?: string | { in: string[] };
  assigneeUserId?: string | null;
  assigneeTechId?: string | null;
}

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
  pendingClauses?: ExpensePendingClause[];
}

export interface PaginatedExpenses {
  data: IExpenseReport[];
  meta: { total: number; page: number; limit: number; totalPages: number };
}

export interface ApprovalAdminOption {
  id: string;
  name: string;
  email: string;
  superAdminLevel: string;
}

export interface ExpenseAssigneeOption {
  id: string;
  name: string;
  email: string | null;
  type: "USER" | "TECHNICIAN";
  label: string;
  isSystemAdmin?: boolean;
  orgRoleCode?: string | null;
}

export interface IExpenseRepository {
  findAll(filters: ExpenseFilters): Promise<PaginatedExpenses>;
  findById(id: string, detail?: boolean): Promise<IExpenseReport | null>;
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
  searchAssigneeOptions(
    q: string | undefined,
    limit: number,
  ): Promise<ExpenseAssigneeOption[]>;
}
