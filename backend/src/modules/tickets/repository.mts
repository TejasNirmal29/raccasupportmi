// src/modules/ticket/repository.mts
import { prisma } from "@/lib/prisma.mts";
import { Prisma } from "@prisma/client.ts";
import type {
  ITicketRepository,
  ITicket,
  ITicketStatusHistory,
  CreateTicketData,
  UpdateTicketData,
  AddStatusHistoryData,
  TicketFilters,
  PaginatedTickets,
} from "./interface.mts";

// ─── Full include (detail view) ───────────────────────────────────────────────
export const ticketInclude = {
  customer: {
    select: {
      id: true,
      companyName: true,
      pocName: true,
      pocPhone: true,
      secondaryPocPhone: true,
      pocEmail: true,
      gmapLink: true,
      category: { select: { id: true, name: true } },
    },
  },
  productCategory: { select: { id: true, name: true } },
  issueType: { select: { id: true, name: true } },
  jobType: { select: { id: true, name: true, isOther: true } },
  warranty: {
    select: { id: true, warrantyNo: true, status: true, expiresAt: true },
  },
  technician: { select: { id: true, techId: true, fullName: true } },
  ticketAssignments: {
    select: {
      id: true,
      ticketId: true,
      technicianId: true,
      assignedById: true,
      assignedAt: true,
      technician: {
        select: { id: true, techId: true, fullName: true, email: true },
      },
      assignedBy: { select: { id: true, name: true } },
    },
  },
  createdByUser: { select: { id: true, name: true } },
  createdByTech: { select: { id: true, techId: true, fullName: true } },
  assignedBy: { select: { id: true, name: true } },
} satisfies Prisma.TicketInclude;

// ─── List select (paginated list — lighter payload) ───────────────────────────
export const ticketListSelect = {
  id: true,
  ticketNo: true,
  status: true,
  priority: true,
  source: true,
  issueBrief: true,
  serviceLocation: true,
  serialNumber: true,
  warrantyLinkStatus: true,
  createdAt: true,
  customer: {
    select: {
      id: true,
      companyName: true,
      pocName: true,
      pocPhone: true,
      gmapLink: true,
    },
  },
  productCategory: { select: { id: true, name: true } },
  issueType: { select: { id: true, name: true } },
  jobType: { select: { id: true, name: true, isOther: true } },
  technician: { select: { id: true, techId: true, fullName: true } },
  createdByUser: { select: { name: true } },
  createdByTech: { select: { fullName: true } },
  ticketAssignments: {
    select: {
      id: true,
      ticketId: true,
      technicianId: true,
      assignedById: true,
      assignedAt: true,
      technician: {
        select: { id: true, techId: true, fullName: true, email: true },
      },
      assignedBy: { select: { id: true, name: true } },
    },
  },
} satisfies Prisma.TicketSelect;

class TicketRepository implements ITicketRepository {
  readonly include = ticketInclude;

  async countAll(): Promise<number> {
    return prisma.ticket.count();
  }

  async findAll(filters: TicketFilters): Promise<PaginatedTickets> {
    const page = filters.page > 0 ? filters.page : 1;
    const limit = filters.limit > 0 ? filters.limit : 10;
    const skip = (page - 1) * limit;

    const whereParts: Prisma.TicketWhereInput[] = [];

    if (filters.status) whereParts.push({ status: filters.status });
    if (filters.priority) whereParts.push({ priority: filters.priority });
    if (filters.technicianId) {
      whereParts.push({
        OR: [
          { technicianId: filters.technicianId },
          {
            ticketAssignments: { some: { technicianId: filters.technicianId } },
          },
        ],
      });
    }
    if (filters.productCategoryId) {
      whereParts.push({ productCategoryId: filters.productCategoryId });
    }
    if (filters.jobTypeId) whereParts.push({ jobTypeId: filters.jobTypeId });
    if (filters.branchId) whereParts.push({ branchId: filters.branchId });
    if (filters.fromDate || filters.toDate) {
      whereParts.push({
        createdAt: {
          ...(filters.fromDate && { gte: filters.fromDate }),
          ...(filters.toDate && { lte: filters.toDate }),
        },
      });
    }
    if (filters.search) {
      whereParts.push({
        OR: [
          { ticketNo: { contains: filters.search, mode: "insensitive" } },
          { issueBrief: { contains: filters.search, mode: "insensitive" } },
          { serialNumber: { contains: filters.search, mode: "insensitive" } },
          {
            customer: {
              companyName: { contains: filters.search, mode: "insensitive" },
            },
          },
        ],
      });
    }

    const where: Prisma.TicketWhereInput = whereParts.length
      ? { AND: whereParts }
      : {};

    const [data, total] = await Promise.all([
      prisma.ticket.findMany({
        where,
        select: ticketListSelect,
        orderBy: { createdAt: "desc" },
        skip,
        take: limit,
      }),
      prisma.ticket.count({ where }),
    ]);

    return {
      data: data as unknown as ITicket[],
      meta: { total, page, limit, totalPages: Math.ceil(total / limit) },
    };
  }

  async findById(id: string): Promise<ITicket | null> {
    return prisma.ticket.findUnique({
      where: { id },
      include: ticketInclude,
    }) as Promise<ITicket | null>;
  }

  async create(data: CreateTicketData): Promise<ITicket> {
    return prisma.ticket.create({
      data,
      include: ticketInclude,
    }) as Promise<ITicket>;
  }

  async update(id: string, data: UpdateTicketData): Promise<ITicket> {
    return prisma.ticket.update({
      where: { id },
      data,
      include: ticketInclude,
    }) as Promise<ITicket>;
  }

  // Hard delete (schema: Cascade on statusHistory & escalations, SetNull on auditLogs)
  async delete(id: string): Promise<void> {
    await prisma.ticket.delete({ where: { id } });
  }

  async addStatusHistory(data: AddStatusHistoryData): Promise<void> {
    await prisma.ticketStatusHistory.create({
      data: {
        ticketId: data.ticketId,
        fromStatus: data.fromStatus ?? null,
        toStatus: data.toStatus,
        actorId: data.actorId,
        actorName: data.actorName,
        actorType: data.actorType,
        note: data.note ?? null,
      },
    });
  }

  async getStatusHistory(ticketId: string): Promise<ITicketStatusHistory[]> {
    return prisma.ticketStatusHistory.findMany({
      where: { ticketId },
      orderBy: { changedAt: "asc" },
      select: {
        id: true,
        fromStatus: true,
        toStatus: true,
        actorId: true,
        actorName: true,
        actorType: true,
        changedAt: true,
        note: true,
      },
    }) as Promise<ITicketStatusHistory[]>;
  }
}

export default new TicketRepository();
