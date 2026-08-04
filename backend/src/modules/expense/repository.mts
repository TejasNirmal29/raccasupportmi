// src/modules/expense/repository.mts

import { prisma } from "@/lib/prisma.mts";
import { Prisma } from "@prisma/client.ts";
import type {
  IExpenseRepository,
  IExpenseReport,
  CreateExpenseData,
  UpdateExpenseData,
  ApproveExpenseData,
  ExpenseFilters,
  PaginatedExpenses,
  ApprovalAdminOption,
} from "./interface.mts";

// ─── Shared select ────────────────────────────────────────────────────────────

const expenseSelect = {
  id: true,
  category: true,
  otherCategory: true,
  spentAt: true,
  amount: true,
  description: true,
  customerName: true,
  poNumber: true,
  receiptUrl: true,
  branchId: true,

  // Pre-approval
  approvalTakenFromType: true,
  approvalTakenFromId: true,
  approvalTakenFromName: true,
  approvalTakenFrom: {
    select: { id: true, name: true, superAdminLevel: true },
  },

  // Final system approval
  status: true,
  rejectionReason: true,
  approvedById: true,
  approvedByName: true,
  approvedAt: true,
  approvedBy: {
    select: { id: true, name: true, superAdminLevel: true },
  },

  // Submitter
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

type ExpenseRow = Prisma.ExpenseReportGetPayload<{
  select: typeof expenseSelect;
}>;

function mapExpense(raw: ExpenseRow): IExpenseReport {
  return {
    id: raw.id,
    category: raw.category,
    otherCategory: raw.otherCategory,
    spentAt: raw.spentAt,
    amount: Number(raw.amount),
    description: raw.description,
    branchId: raw.branchId,
    customerName: raw.customerName,
    poNumber: raw.poNumber,
    receiptUrl: raw.receiptUrl,

    // Pre-approval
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

    // Final system approval
    status: raw.status,
    rejectionReason: raw.rejectionReason,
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

    // Submitter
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

    createdAt: raw.createdAt,
    updatedAt: raw.updatedAt,
  };
}

// ─── Where builder ────────────────────────────────────────────────────────────

function buildWhere(filters: ExpenseFilters): Prisma.ExpenseReportWhereInput {
  return {
    ...(filters.status && { status: filters.status }),
    ...(filters.category && { category: filters.category }),
    ...(filters.branchId && { branchId: filters.branchId }),
    ...(filters.approvalTakenFromType && {
      approvalTakenFromType: filters.approvalTakenFromType,
    }),
    ...(filters.submittedByUserId && {
      submittedByUserId: filters.submittedByUserId,
    }),
    ...(filters.submittedByTechId && {
      submittedByTechId: filters.submittedByTechId,
    }),
    ...(filters.submitterType === "USER" && {
      submittedByUserId: { not: null },
    }),
    ...(filters.submitterType === "TECHNICIAN" && {
      submittedByTechId: { not: null },
    }),
    ...(filters.dateFrom || filters.dateTo
      ? {
          spentAt: {
            ...(filters.dateFrom && { gte: filters.dateFrom }),
            ...(filters.dateTo && { lte: filters.dateTo }),
          },
        }
      : {}),
    ...(filters.search && {
      OR: [
        {
          submittedByActorName: {
            contains: filters.search,
            mode: "insensitive",
          },
        },
        { customerName: { contains: filters.search, mode: "insensitive" } },
        { poNumber: { contains: filters.search, mode: "insensitive" } },
        { description: { contains: filters.search, mode: "insensitive" } },
        { otherCategory: { contains: filters.search, mode: "insensitive" } },
        {
          approvalTakenFromName: {
            contains: filters.search,
            mode: "insensitive",
          },
        },
      ],
    }),
  };
}

// ─── Repository ───────────────────────────────────────────────────────────────

class ExpenseRepository implements IExpenseRepository {
  // ─── Find all (admin — sees everything) ───────────────────────────────────

  async findAll(filters: ExpenseFilters): Promise<PaginatedExpenses> {
    const page = Math.max(filters.page, 1);
    const limit = Math.max(filters.limit, 1);
    const skip = (page - 1) * limit;
    const where = buildWhere(filters);

    const [data, total] = await prisma.$transaction([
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

  // ─── Find own expenses (submitter-scoped) ─────────────────────────────────

  async findMyExpenses(
    actorId: string,
    actorType: "USER" | "TECHNICIAN",
    filters: ExpenseFilters,
  ): Promise<PaginatedExpenses> {
    const page = Math.max(filters.page, 1);
    const limit = Math.max(filters.limit, 1);
    const skip = (page - 1) * limit;

    const baseWhere: Prisma.ExpenseReportWhereInput =
      actorType === "USER"
        ? { submittedByUserId: actorId }
        : { submittedByTechId: actorId };

    const where: Prisma.ExpenseReportWhereInput = {
      ...baseWhere,
      ...(filters.status && { status: filters.status }),
      ...(filters.category && { category: filters.category }),
      ...(filters.branchId && { branchId: filters.branchId }),
      ...(filters.search && {
        OR: [
          {
            submittedByActorName: {
              contains: filters.search,
              mode: "insensitive",
            },
          },
          { customerName: { contains: filters.search, mode: "insensitive" } },
          { poNumber: { contains: filters.search, mode: "insensitive" } },
          { description: { contains: filters.search, mode: "insensitive" } },
          { otherCategory: { contains: filters.search, mode: "insensitive" } },
          {
            approvalTakenFromName: {
              contains: filters.search,
              mode: "insensitive",
            },
          },
        ],
      }),
      ...(filters.dateFrom || filters.dateTo
        ? {
            spentAt: {
              ...(filters.dateFrom && { gte: filters.dateFrom }),
              ...(filters.dateTo && { lte: filters.dateTo }),
            },
          }
        : {}),
    };

    const [data, total] = await prisma.$transaction([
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

  // ─── Find by ID ───────────────────────────────────────────────────────────

  async findById(id: string): Promise<IExpenseReport | null> {
    const raw = await prisma.expenseReport.findUnique({
      where: { id },
      select: expenseSelect,
    });
    return raw ? mapExpense(raw) : null;
  }

  // ─── Create ───────────────────────────────────────────────────────────────

  async create(data: CreateExpenseData): Promise<IExpenseReport> {
    const raw = await prisma.expenseReport.create({
      data: {
        category: data.category,
        otherCategory: data.otherCategory ?? null,
        spentAt: data.spentAt,
        amount: data.amount,
        description: data.description ?? null,
        customerName: data.customerName ?? null,
        poNumber: data.poNumber ?? null,
        receiptUrl: data.receiptUrl, // ← correct field, direct array

        // Pre-approval
        approvalTakenFromType: data.approvalTakenFromType,
        approvalTakenFromName: data.approvalTakenFromName ?? null,
        ...(data.approvalTakenFromId
          ? {
              approvalTakenFrom: {
                connect: { id: data.approvalTakenFromId },
              },
            }
          : {}),

        // Submitter
        submittedByActorName: data.submittedByActorName,
        submittedByActorType: data.submittedByActorType,
        ...(data.submittedByUserId
          ? { submittedByUser: { connect: { id: data.submittedByUserId } } }
          : {}),
        ...(data.submittedByTechId
          ? { submittedByTech: { connect: { id: data.submittedByTechId } } }
          : {}),
        branch: { connect: { id: data.branchId } },
      },
      select: expenseSelect,
    });
    return mapExpense(raw);
  }

  // ─── Update ───────────────────────────────────────────────────────────────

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
          receiptUrl: data.receiptUrl, // ← correct field
        }),

        // Pre-approval update
        ...(data.approvalTakenFromType !== undefined && {
          approvalTakenFromType: data.approvalTakenFromType,
        }),
        ...(data.approvalTakenFromName !== undefined && {
          approvalTakenFromName: data.approvalTakenFromName,
        }),
        // Handle FK connect / disconnect
        ...(data.approvalTakenFromId !== undefined
          ? data.approvalTakenFromId
            ? {
                approvalTakenFrom: {
                  connect: { id: data.approvalTakenFromId },
                },
              }
            : { approvalTakenFrom: { disconnect: true } }
          : {}),
      },
      select: expenseSelect,
    });
    return mapExpense(raw);
  }

  // ─── Approve / Reject ─────────────────────────────────────────────────────

  async approve(id: string, data: ApproveExpenseData): Promise<IExpenseReport> {
    const raw = await prisma.expenseReport.update({
      where: { id },
      data: {
        status: data.status,
        rejectionReason: data.rejectionReason ?? null,
        approvedById: data.approvedById,
        approvedByName: data.approvedByName,
        approvedAt: data.approvedAt,
      },
      select: expenseSelect,
    });
    return mapExpense(raw);
  }

  // ─── Hard delete ──────────────────────────────────────────────────────────

  async hardDelete(id: string): Promise<void> {
    await prisma.expenseReport.delete({ where: { id } });
  }

  // ─── Level-1 admin dropdown ───────────────────────────────────────────────
  //
  // Returns all active LEVEL_1 Super Admins.  This list is used for:
  //   (a) the "Approval Taken From" dropdown when submitting an expense
  //   (b) confirming the approver's identity before final system approval
  //
  async findApprovalAdminOptions(): Promise<ApprovalAdminOption[]> {
    return prisma.user.findMany({
      where: {
        isActive: true,
        role: "SUPER_ADMIN",
        superAdminLevel: "LEVEL_1",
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
}

export default new ExpenseRepository();
