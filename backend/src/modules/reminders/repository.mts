// src/modules/reminder/repository.mts

import { prisma } from "@/lib/prisma.mts";
import type {
  IReminder,
  PaginatedReminders,
  ReminderFilters,
} from "./interface.mts";

class ReminderRepository {
  async findOpenTickets(filters: ReminderFilters): Promise<PaginatedReminders> {
    const page = Math.max(1, filters.page);
    const limit = Math.max(1, filters.limit);
    const skip = (page - 1) * limit;
    const cutoff = new Date(Date.now() - filters.thresholdMs);

    const where = {
      status: { not: "DONE" as const },
      createdAt: { lte: cutoff },
      // Technicians only see their own tickets
      ...(filters.technicianId ? { technicianId: filters.technicianId } : {}),
      ...(filters.search
        ? {
            OR: [
              {
                ticketNo: {
                  contains: filters.search,
                  mode: "insensitive" as const,
                },
              },
              {
                customer: {
                  companyName: {
                    contains: filters.search,
                    mode: "insensitive" as const,
                  },
                },
              },
            ],
          }
        : {}),
    };

    const [rows, total] = await prisma.$transaction([
      prisma.ticket.findMany({
        where,
        orderBy: { createdAt: "asc" }, // oldest first — most urgent
        skip,
        take: limit,
        select: {
          id: true,
          ticketNo: true,
          issueBrief: true,
          status: true,
          priority: true,
          createdAt: true,
          technicianId: true,
          customer: { select: { id: true, companyName: true } },
        },
      }),
      prisma.ticket.count({ where }),
    ]);

    const now = Date.now();

    const data: IReminder[] = rows.map((t) => ({
      id: t.id,
      ticketNo: t.ticketNo,
      issueBrief: t.issueBrief,
      status: t.status,
      priority: t.priority,
      createdAt: t.createdAt,
      hoursOpen: Math.floor((now - t.createdAt.getTime()) / 3_600_000),
      technicianId: t.technicianId,
      customerId: t.customer.id,
      companyName: t.customer.companyName,
    }));

    return {
      data,
      meta: { total, page, limit, totalPages: Math.ceil(total / limit) },
    };
  }

  async countOpenTickets(
    filters: Omit<ReminderFilters, "page" | "limit">,
  ): Promise<number> {
    const cutoff = new Date(Date.now() - filters.thresholdMs);
    return prisma.ticket.count({
      where: {
        status: { not: "DONE" as const },
        createdAt: { lte: cutoff },
        ...(filters.technicianId ? { technicianId: filters.technicianId } : {}),
      },
    });
  }
}

export default new ReminderRepository();
