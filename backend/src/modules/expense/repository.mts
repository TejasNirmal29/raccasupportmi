// src/modules/expense/repository.mts

import path from "node:path";
import { prisma } from "@/lib/prisma.mts";
import { Prisma } from "@prisma/client.ts";
import { generateExpenseNo } from "@/utils/generateEntityNo.mts";
import type {
  IExpenseRepository,
  IExpenseReport,
  CreateExpenseData,
  UpdateExpenseData,
  ApproveExpenseData,
  ExpenseFilters,
  PaginatedExpenses,
  ApprovalAdminOption,
  ExpenseAssigneeOption,
} from "./interface.mts";
import { excludeTechniciansWithAdminIdentity } from "./assignee-identity.mts";

const expenseSelect = {
  id: true,
  expenseNo: true,
  category: true,
  otherCategory: true,
  spentAt: true,
  amount: true,
  approvedAmount: true,
  description: true,
  customerName: true,
  poNumber: true,
  receiptUrl: true,
  branchId: true,

  approvalTakenFromType: true,
  approvalTakenFromId: true,
  approvalTakenFromName: true,
  approvalTakenFrom: {
    select: { id: true, name: true, superAdminLevel: true },
  },

  status: true,
  queryTarget: true,
  currentLevel: true,
  rejectionReason: true,

  assigneeUserId: true,
  assigneeTechId: true,
  assigneeUser: {
    select: { id: true, name: true, role: true },
  },
  assigneeTech: {
    select: { id: true, fullName: true, role: true },
  },

  approvedById: true,
  approvedByName: true,
  approvedAt: true,
  approvedBy: {
    select: { id: true, name: true, superAdminLevel: true },
  },

  paymentRef: true,
  paidAt: true,
  paidAmount: true,
  paymentMethod: true,
  paymentNote: true,
  paidById: true,
  paidByName: true,

  closedAt: true,
  closedById: true,
  closedByName: true,
  closeReason: true,

  submittedByUserId: true,
  submittedByTechId: true,
  submittedByActorName: true,
  submittedByActorType: true,
  submittedByUser: {
    select: { id: true, name: true, role: true },
  },
  submittedByTech: {
    select: { id: true, fullName: true, role: true },
  },

  createdAt: true,
  updatedAt: true,
} satisfies Prisma.ExpenseReportSelect;

const expenseDetailSelect = {
  ...expenseSelect,
  statusHistory: {
    orderBy: { createdAt: "asc" as const },
    select: {
      id: true,
      fromStatus: true,
      toStatus: true,
      changedByUserId: true,
      changedByTechId: true,
      changedByName: true,
      note: true,
      createdAt: true,
    },
  },
  assignmentEvents: {
    orderBy: { createdAt: "asc" as const },
    select: {
      id: true,
      action: true,
      note: true,
      actorUserId: true,
      actorTechId: true,
      actorName: true,
      fromUserId: true,
      fromTechId: true,
      toUserId: true,
      toTechId: true,
      createdAt: true,
      toUser: { select: { id: true, name: true } },
      toTech: { select: { id: true, fullName: true } },
      fromUser: { select: { id: true, name: true } },
      fromTech: { select: { id: true, fullName: true } },
    },
  },
  comments: {
    orderBy: { createdAt: "asc" as const },
    select: {
      id: true,
      userId: true,
      techId: true,
      authorName: true,
      authorRole: true,
      body: true,
      createdAt: true,
      attachments: {
        orderBy: { createdAt: "asc" as const },
        select: {
          id: true,
          commentId: true,
          kind: true,
          fileName: true,
          filePath: true,
          mimeType: true,
          fileSize: true,
          uploadedByUserId: true,
          uploadedByTechId: true,
          createdAt: true,
        },
      },
    },
  },
  attachments: {
    orderBy: { createdAt: "asc" as const },
    select: {
      id: true,
      commentId: true,
      kind: true,
      fileName: true,
      filePath: true,
      mimeType: true,
      fileSize: true,
      uploadedByUserId: true,
      uploadedByTechId: true,
      createdAt: true,
    },
  },
} satisfies Prisma.ExpenseReportSelect;

type ExpenseRow = Prisma.ExpenseReportGetPayload<{
  select: typeof expenseSelect;
}>;
type ExpenseDetailRow = Prisma.ExpenseReportGetPayload<{
  select: typeof expenseDetailSelect;
}>;

type MappableExpense = ExpenseRow & {
  statusHistory?: ExpenseDetailRow["statusHistory"];
  assignmentEvents?: ExpenseDetailRow["assignmentEvents"];
  comments?: ExpenseDetailRow["comments"];
  attachments?: ExpenseDetailRow["attachments"];
};

function mapExpense(raw: MappableExpense): IExpenseReport {
  return {
    id: raw.id,
    expenseNo: raw.expenseNo,
    category: raw.category,
    otherCategory: raw.otherCategory,
    spentAt: raw.spentAt,
    amount: Number(raw.amount),
    approvedAmount:
      raw.approvedAmount != null ? Number(raw.approvedAmount) : null,
    description: raw.description,
    branchId: raw.branchId,
    customerName: raw.customerName,
    poNumber: raw.poNumber,
    receiptUrl: raw.receiptUrl,

    approvalTakenFromType: raw.approvalTakenFromType,
    approvalTakenFromId: raw.approvalTakenFromId,
    approvalTakenFromName: raw.approvalTakenFromName,
    approvalTakenFrom: raw.approvalTakenFrom
      ? {
          id: raw.approvalTakenFrom.id,
          name: raw.approvalTakenFrom.name,
          superAdminLevel: raw.approvalTakenFrom.superAdminLevel ?? "",
        }
      : null,

    status: raw.status,
    queryTarget: raw.queryTarget ?? null,
    currentLevel: raw.currentLevel ?? 0,
    rejectionReason: raw.rejectionReason,

    assigneeUserId: raw.assigneeUserId,
    assigneeTechId: raw.assigneeTechId,
    assigneeUser: raw.assigneeUser
      ? {
          id: raw.assigneeUser.id,
          name: raw.assigneeUser.name,
          role: raw.assigneeUser.role,
        }
      : null,
    assigneeTech: raw.assigneeTech
      ? {
          id: raw.assigneeTech.id,
          fullName: raw.assigneeTech.fullName,
          role: raw.assigneeTech.role,
        }
      : null,

    approvedById: raw.approvedById,
    approvedByName: raw.approvedByName,
    approvedAt: raw.approvedAt,
    approver: raw.approvedBy
      ? {
          id: raw.approvedBy.id,
          name: raw.approvedBy.name,
          superAdminLevel: raw.approvedBy.superAdminLevel ?? "",
        }
      : null,

    paymentRef: raw.paymentRef,
    paidAt: raw.paidAt,
    paidAmount: raw.paidAmount != null ? Number(raw.paidAmount) : null,
    paymentMethod: raw.paymentMethod,
    paymentNote: raw.paymentNote,
    paidById: raw.paidById,
    paidByName: raw.paidByName,

    closedAt: raw.closedAt,
    closedById: raw.closedById,
    closedByName: raw.closedByName,
    closeReason: raw.closeReason,

    submittedByUserId: raw.submittedByUserId,
    submittedByTechId: raw.submittedByTechId,
    submittedByActorName: raw.submittedByActorName,
    submittedByActorType: raw.submittedByActorType,
    submitter: raw.submittedByUser
      ? {
          id: raw.submittedByUser.id,
          name: raw.submittedByUser.name,
          role: raw.submittedByUser.role,
        }
      : raw.submittedByTech
        ? {
            id: raw.submittedByTech.id,
            fullName: raw.submittedByTech.fullName,
            role: raw.submittedByTech.role,
          }
        : null,

    ...("statusHistory" in raw && raw.statusHistory
      ? { statusHistory: raw.statusHistory }
      : {}),
    ...("assignmentEvents" in raw && raw.assignmentEvents
      ? { assignmentEvents: raw.assignmentEvents }
      : {}),
    ...("comments" in raw && raw.comments ? { comments: raw.comments } : {}),
    ...("attachments" in raw && raw.attachments
      ? { attachments: raw.attachments }
      : {}),

    createdAt: raw.createdAt,
    updatedAt: raw.updatedAt,
  };
}

function statusWhere(
  status: ExpenseFilters["status"],
): Prisma.ExpenseReportWhereInput["status"] {
  if (!status) return undefined;
  // UI "Pending assignee" — legacy pending + resubmitted (shown as pending assignee).
  // Do not include QUERY_RAISED (separate filter / label).
  if (
    status === "PENDING" ||
    status === "PENDING_BRANCH_HEAD" ||
    status === "PENDING_SUPER_ADMIN" ||
    status === "PENDING_ASSIGNEE" ||
    status === "RESUBMITTED"
  ) {
    return {
      in: [
        "PENDING",
        "PENDING_BRANCH_HEAD",
        "PENDING_SUPER_ADMIN",
        "PENDING_ASSIGNEE",
        "RESUBMITTED",
      ],
    };
  }
  // UI "Pending payment" — include legacy APPROVED
  if (status === "APPROVED" || status === "PENDING_PAYMENT") {
    return { in: ["APPROVED", "PENDING_PAYMENT"] };
  }
  return status;
}

function pendingClauseWhere(
  clauses: NonNullable<ExpenseFilters["pendingClauses"]>,
): Prisma.ExpenseReportWhereInput {
  return {
    OR: clauses.map((clause) => ({
      status: Array.isArray(clause.status)
        ? { in: clause.status }
        : clause.status,
      ...(clause.queryTarget ? { queryTarget: clause.queryTarget } : {}),
      ...(clause.approvalTakenFromId !== undefined
        ? { approvalTakenFromId: clause.approvalTakenFromId }
        : {}),
      ...(clause.branchId !== undefined ? { branchId: clause.branchId } : {}),
      ...(clause.assigneeUserId !== undefined
        ? { assigneeUserId: clause.assigneeUserId }
        : {}),
      ...(clause.assigneeTechId !== undefined
        ? { assigneeTechId: clause.assigneeTechId }
        : {}),
    })),
  };
}

function searchOr(search: string): Prisma.ExpenseReportWhereInput["OR"] {
  return [
    { expenseNo: { contains: search, mode: "insensitive" } },
    { paymentRef: { contains: search, mode: "insensitive" } },
    {
      submittedByActorName: {
        contains: search,
        mode: "insensitive",
      },
    },
    { customerName: { contains: search, mode: "insensitive" } },
    { poNumber: { contains: search, mode: "insensitive" } },
    { description: { contains: search, mode: "insensitive" } },
    { otherCategory: { contains: search, mode: "insensitive" } },
    {
      approvalTakenFromName: {
        contains: search,
        mode: "insensitive",
      },
    },
    {
      assigneeUser: {
        is: { name: { contains: search, mode: "insensitive" } },
      },
    },
    {
      assigneeTech: {
        is: { fullName: { contains: search, mode: "insensitive" } },
      },
    },
  ];
}

function buildWhere(filters: ExpenseFilters): Prisma.ExpenseReportWhereInput {
  const status = statusWhere(filters.status);
  return {
    ...(status && { status }),
    ...(filters.pendingClauses?.length
      ? pendingClauseWhere(filters.pendingClauses)
      : {}),
    ...(filters.category && { category: filters.category }),
    ...(filters.branchId && { branchId: filters.branchId }),
    ...(filters.approvalTakenFromType && {
      approvalTakenFromType: filters.approvalTakenFromType,
    }),
    ...(filters.submittedByUserId
      ? { submittedByUserId: filters.submittedByUserId }
      : filters.submitterType === "USER"
        ? { submittedByUserId: { not: null } }
        : {}),
    ...(filters.submittedByTechId
      ? { submittedByTechId: filters.submittedByTechId }
      : filters.submitterType === "TECHNICIAN"
        ? { submittedByTechId: { not: null } }
        : {}),
    ...(filters.dateFrom || filters.dateTo
      ? {
          spentAt: {
            ...(filters.dateFrom && { gte: filters.dateFrom }),
            ...(filters.dateTo && { lte: filters.dateTo }),
          },
        }
      : {}),
    ...(filters.search && { OR: searchOr(filters.search) }),
  };
}

function workflowPatch(data: ApproveExpenseData | UpdateExpenseData) {
  return {
    ...(data.status !== undefined && { status: data.status }),
    ...(data.currentLevel !== undefined && {
      currentLevel: data.currentLevel,
    }),
    ...(data.queryTarget !== undefined && {
      queryTarget: data.queryTarget,
    }),
    ...(data.rejectionReason !== undefined && {
      rejectionReason: data.rejectionReason,
    }),
    ...(data.approvedById !== undefined
      ? data.approvedById
        ? { approvedBy: { connect: { id: data.approvedById } } }
        : { approvedBy: { disconnect: true } }
      : {}),
    ...(data.approvedByName !== undefined && {
      approvedByName: data.approvedByName,
    }),
    ...(data.approvedAt !== undefined && { approvedAt: data.approvedAt }),
    ...(data.approvedAmount !== undefined && {
      approvedAmount: data.approvedAmount,
    }),
    ...(data.assigneeUserId !== undefined
      ? data.assigneeUserId
        ? { assigneeUser: { connect: { id: data.assigneeUserId } } }
        : { assigneeUser: { disconnect: true } }
      : {}),
    ...(data.assigneeTechId !== undefined
      ? data.assigneeTechId
        ? { assigneeTech: { connect: { id: data.assigneeTechId } } }
        : { assigneeTech: { disconnect: true } }
      : {}),
    ...(data.paymentRef !== undefined && { paymentRef: data.paymentRef }),
    ...(data.paidAt !== undefined && { paidAt: data.paidAt }),
    ...(data.paidAmount !== undefined && { paidAmount: data.paidAmount }),
    ...(data.paymentMethod !== undefined && {
      paymentMethod: data.paymentMethod,
    }),
    ...(data.paymentNote !== undefined && { paymentNote: data.paymentNote }),
    ...(data.paidById !== undefined
      ? data.paidById
        ? { paidBy: { connect: { id: data.paidById } } }
        : { paidBy: { disconnect: true } }
      : {}),
    ...(data.paidByName !== undefined && { paidByName: data.paidByName }),
    ...(data.closedAt !== undefined && { closedAt: data.closedAt }),
    ...(data.closedById !== undefined
      ? data.closedById
        ? { closedBy: { connect: { id: data.closedById } } }
        : { closedBy: { disconnect: true } }
      : {}),
    ...(data.closedByName !== undefined && {
      closedByName: data.closedByName,
    }),
    ...(data.closeReason !== undefined && { closeReason: data.closeReason }),
  };
}

class ExpenseRepository implements IExpenseRepository {
  async findAll(filters: ExpenseFilters): Promise<PaginatedExpenses> {
    const page = Math.max(filters.page, 1);
    const limit = Math.max(filters.limit, 1);
    const skip = (page - 1) * limit;
    const where = buildWhere(filters);

    const [data, total] = await Promise.all([
      prisma.expenseReport.findMany({
        where,
        select: expenseSelect,
        orderBy: { createdAt: "desc" },
        skip,
        take: limit,
      }),
      prisma.expenseReport.count({ where }),
    ]);

    return {
      data: data.map(mapExpense),
      meta: { total, page, limit, totalPages: Math.ceil(total / limit) },
    };
  }

  async findMyExpenses(
    actorId: string,
    actorType: "USER" | "TECHNICIAN",
    filters: ExpenseFilters,
  ): Promise<PaginatedExpenses> {
    const page = Math.max(filters.page, 1);
    const limit = Math.max(filters.limit, 1);
    const skip = (page - 1) * limit;

    const ownership: Prisma.ExpenseReportWhereInput =
      actorType === "USER"
        ? {
            OR: [
              { submittedByUserId: actorId },
              { assigneeUserId: actorId },
            ],
          }
        : {
            OR: [
              { submittedByTechId: actorId },
              { assigneeTechId: actorId },
            ],
          };

    const status = statusWhere(filters.status);
    const where: Prisma.ExpenseReportWhereInput = {
      AND: [
        ownership,
        {
          ...(status && { status }),
          ...(filters.pendingClauses?.length
            ? pendingClauseWhere(filters.pendingClauses)
            : {}),
          ...(filters.category && { category: filters.category }),
          ...(filters.branchId && { branchId: filters.branchId }),
          ...(filters.search && { OR: searchOr(filters.search) }),
          ...(filters.dateFrom || filters.dateTo
            ? {
                spentAt: {
                  ...(filters.dateFrom && { gte: filters.dateFrom }),
                  ...(filters.dateTo && { lte: filters.dateTo }),
                },
              }
            : {}),
        },
      ],
    };

    const [data, total] = await Promise.all([
      prisma.expenseReport.findMany({
        where,
        select: expenseSelect,
        orderBy: { createdAt: "desc" },
        skip,
        take: limit,
      }),
      prisma.expenseReport.count({ where }),
    ]);

    return {
      data: data.map(mapExpense),
      meta: { total, page, limit, totalPages: Math.ceil(total / limit) },
    };
  }

  async findById(
    id: string,
    detail = false,
  ): Promise<IExpenseReport | null> {
    const raw = await prisma.expenseReport.findUnique({
      where: { id },
      select: detail ? expenseDetailSelect : expenseSelect,
    });
    return raw ? mapExpense(raw as MappableExpense) : null;
  }

  async create(data: CreateExpenseData): Promise<IExpenseReport> {
    const raw = await prisma.$transaction(async (tx) => {
      const expenseNo = data.expenseNo ?? (await generateExpenseNo(tx));
      return tx.expenseReport.create({
        data: {
          expenseNo,
          category: data.category,
          otherCategory: data.otherCategory ?? null,
          spentAt: data.spentAt,
          amount: data.amount,
          description: data.description ?? null,
          customerName: data.customerName ?? null,
          poNumber: data.poNumber ?? null,
          receiptUrl: data.receiptUrl,
          status: data.status ?? "DRAFT",
          currentLevel: data.currentLevel ?? 0,
          queryTarget: data.queryTarget ?? null,

          approvalTakenFromType: data.approvalTakenFromType,
          approvalTakenFromName:
            data.approvalTakenFromName ??
            (data.approvalTakenFromType === "OTHER" ? "Not specified" : null),
          ...(data.approvalTakenFromId
            ? {
                approvalTakenFrom: {
                  connect: { id: data.approvalTakenFromId },
                },
              }
            : {}),

          ...(data.assigneeUserId
            ? { assigneeUser: { connect: { id: data.assigneeUserId } } }
            : {}),
          ...(data.assigneeTechId
            ? { assigneeTech: { connect: { id: data.assigneeTechId } } }
            : {}),

          submittedByActorName: data.submittedByActorName,
          submittedByActorType: data.submittedByActorType,
          ...(data.submittedByUserId
            ? { submittedByUser: { connect: { id: data.submittedByUserId } } }
            : {}),
          ...(data.submittedByTechId
            ? { submittedByTech: { connect: { id: data.submittedByTechId } } }
            : {}),
          branch: { connect: { id: data.branchId } },
          ...(data.receiptUrl.length
            ? {
                attachments: {
                  create: data.receiptUrl.map((filePath) => ({
                    kind: "ORIGINAL" as const,
                    fileName: path.basename(filePath.replace(/\\/g, "/")),
                    filePath,
                    ...(data.submittedByUserId
                      ? { uploadedByUserId: data.submittedByUserId }
                      : {}),
                    ...(data.submittedByTechId
                      ? { uploadedByTechId: data.submittedByTechId }
                      : {}),
                  })),
                },
              }
            : {}),
        },
        select: expenseSelect,
      });
    });
    return mapExpense(raw);
  }

  async update(id: string, data: UpdateExpenseData): Promise<IExpenseReport> {
    const raw = await prisma.expenseReport.update({
      where: { id },
      data: {
        ...(data.category !== undefined && { category: data.category }),
        ...(data.otherCategory !== undefined && {
          otherCategory: data.otherCategory,
        }),
        ...(data.spentAt !== undefined && { spentAt: data.spentAt }),
        ...(data.amount !== undefined && { amount: data.amount }),
        ...(data.description !== undefined && {
          description: data.description,
        }),
        ...(data.customerName !== undefined && {
          customerName: data.customerName,
        }),
        ...(data.poNumber !== undefined && { poNumber: data.poNumber }),
        ...(data.receiptUrl !== undefined && {
          receiptUrl: data.receiptUrl,
        }),
        ...workflowPatch(data),

        ...(data.approvalTakenFromType !== undefined && {
          approvalTakenFromType: data.approvalTakenFromType,
        }),
        ...(data.approvalTakenFromName !== undefined && {
          approvalTakenFromName: data.approvalTakenFromName,
        }),
        ...(data.approvalTakenFromId !== undefined
          ? data.approvalTakenFromId
            ? {
                approvalTakenFrom: {
                  connect: { id: data.approvalTakenFromId },
                },
              }
            : { approvalTakenFrom: { disconnect: true } }
          : {}),
      } as Prisma.ExpenseReportUpdateInput,
      select: expenseSelect,
    });
    return mapExpense(raw);
  }

  async approve(id: string, data: ApproveExpenseData): Promise<IExpenseReport> {
    const raw = await prisma.expenseReport.update({
      where: { id },
      data: workflowPatch(data) as Prisma.ExpenseReportUpdateInput,
      select: expenseSelect,
    });
    return mapExpense(raw);
  }

  async hardDelete(id: string): Promise<void> {
    await prisma.expenseReport.delete({ where: { id } });
  }

  async findApprovalAdminOptions(): Promise<ApprovalAdminOption[]> {
    return prisma.user.findMany({
      where: {
        isActive: true,
        role: "SUPER_ADMIN",
      },
      select: {
        id: true,
        name: true,
        email: true,
        superAdminLevel: true,
      },
      orderBy: { name: "asc" },
    }) as Promise<ApprovalAdminOption[]>;
  }

  async searchAssigneeOptions(
    q: string | undefined,
    limit: number,
  ): Promise<ExpenseAssigneeOption[]> {
    const term = q?.trim();
    const take = Math.min(Math.max(limit, 1), 50);
    const nameFilter = term
      ? { contains: term, mode: "insensitive" as const }
      : undefined;

    const fetchTake = Math.min(take * 2, 50);

    const [admins, techs] = await Promise.all([
      prisma.user.findMany({
        where: {
          isActive: true,
          role: "SUPER_ADMIN",
          ...(nameFilter
            ? {
                OR: [
                  { name: nameFilter },
                  { email: nameFilter },
                ],
              }
            : {}),
        },
        select: {
          id: true,
          name: true,
          email: true,
          isSystemAdmin: true,
          orgRole: { select: { code: true } },
        },
        orderBy: { name: "asc" },
        take: fetchTake,
      }),
      prisma.technician.findMany({
        where: {
          isActive: true,
          ...(nameFilter
            ? {
                OR: [
                  { fullName: nameFilter },
                  { email: nameFilter },
                ],
              }
            : {}),
        },
        select: {
          id: true,
          fullName: true,
          email: true,
          orgRole: { select: { code: true } },
        },
        orderBy: { fullName: "asc" },
        take: fetchTake,
      }),
    ]);

    const adminOpts: ExpenseAssigneeOption[] = admins.map((u) => ({
      id: u.id,
      name: u.name,
      email: u.email,
      type: "USER",
      label: `${u.name} (Admin${u.isSystemAdmin ? " · System Admin" : ""})`,
      isSystemAdmin: u.isSystemAdmin,
      orgRoleCode: u.orgRole?.code ?? null,
    }));

    const canonicalTechs = excludeTechniciansWithAdminIdentity(admins, techs);
    const techOpts: ExpenseAssigneeOption[] = canonicalTechs.map((t) => ({
      id: t.id,
      name: t.fullName,
      email: t.email,
      type: "TECHNICIAN",
      label: `${t.fullName} (Technician)`,
      orgRoleCode: t.orgRole?.code ?? null,
    }));

    return [...adminOpts, ...techOpts]
      .sort((a, b) => a.name.localeCompare(b.name))
      .slice(0, take);
  }
}

export default new ExpenseRepository();
