import { prisma } from "@/lib/prisma.mts";
import { Prisma } from "@prisma/client.ts";
import type {
  ITicketRepository, ITicket, ITicketStatusHistory,
  CreateTicketData, UpdateTicketData, AddStatusHistoryData,
  TicketFilters, PaginatedTickets,
} from "./interface.mts";

export const ticketInclude = {
  customer: { select: { id: true, companyName: true, pocName: true, pocPhone: true, pocEmail: true } },
  productCategory: { select: { id: true, name: true } },
  technician: { select: { id: true, techId: true, fullName: true } },
  createdByUser: { select: { id: true, name: true } },
  createdByTech: { select: { id: true, techId: true, fullName: true } },
  assignedBy: { select: { id: true, name: true } },
} satisfies Prisma.TicketInclude;

export const ticketListSelect = {
  id: true,
  ticketNo: true,
  status: true,
  priority: true,
  issueBrief: true,
  serviceLocation: true,
  createdAt: true,
  customer: { select: { companyName: true, pocName: true } },
  productCategory: { select: { name: true } },
  technician: { select: { fullName: true } },
  createdByUser: { select: { name: true } },
  createdByTech: { select: { fullName: true } },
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

    const where: Prisma.TicketWhereInput = {
      ...(filters.status && { status: filters.status }),
      ...(filters.priority && { priority: filters.priority }),
      ...(filters.technicianId && { technicianId: filters.technicianId }),
      ...((filters.fromDate || filters.toDate) && {
        createdAt: {
          ...(filters.fromDate && { gte: filters.fromDate }),
          ...(filters.toDate && { lte: filters.toDate }),
        },
      }),
      ...(filters.search && {
        OR: [
          { ticketNo: { contains: filters.search, mode: "insensitive" } },
          { issueBrief: { contains: filters.search, mode: "insensitive" } },
          { customer: { companyName: { contains: filters.search, mode: "insensitive" } } },
        ],
      }),
    };

    const [data, total] = await prisma.$transaction([
      prisma.ticket.findMany({ where, select: ticketListSelect, orderBy: { createdAt: "desc" }, skip, take: limit }),
      prisma.ticket.count({ where }),
    ]);

    return { data: data as ITicket[], meta: { total, page, limit, totalPages: Math.ceil(total / limit) } };
  }

  async findById(id: string): Promise<ITicket | null> {
    return prisma.ticket.findUnique({ where: { id }, include: ticketInclude }) as Promise<ITicket | null>;
  }

  async create(data: CreateTicketData): Promise<ITicket> {
    return prisma.ticket.create({ data, include: ticketInclude }) as Promise<ITicket>;
  }

  async update(id: string, data: UpdateTicketData): Promise<ITicket> {
    return prisma.ticket.update({ where: { id }, data, include: ticketInclude }) as Promise<ITicket>;
  }

  async softDelete(id: string): Promise<void> {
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
      select: { id: true, fromStatus: true, toStatus: true, actorId: true, actorName: true, actorType: true, changedAt: true, note: true },
    }) as Promise<ITicketStatusHistory[]>;
  }
}

export default new TicketRepository();