import { prisma } from "@/lib/prisma.mts";
import { Prisma } from "@prisma/client.ts";
import type {
  ITechnician,
  TechnicianFilters,
  PaginatedTechnicians,
} from "./interface.mts";
import { log } from "node:console";

export const technicianSelect = {
  id: true,
  techId: true,
  fullName: true,
  phone: true,
  email: true,
  city: true,
  panNumber: true,
  address: true,
  isActive: true,
  joinDate: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.TechnicianSelect;

class TechnicianRepository {
  async getOptions() {
    return prisma.technician.findMany({
      select: {
        id: true,
        fullName: true,
      },
      orderBy: { fullName: "asc" },
    });
  }
  async findAll(filters: TechnicianFilters): Promise<PaginatedTechnicians> {
    const { page, limit, search, city, isActive } = filters;
    const skip = (page - 1) * limit;
    log("Repository findAll called with filters:", limit);
    const where: Prisma.TechnicianWhereInput = {
      ...(isActive !== undefined && { isActive }),
      ...(city && { city: { contains: city, mode: "insensitive" } }),
      ...(search && {
        OR: [
          { fullName: { contains: search, mode: "insensitive" } },
          { email: { contains: search, mode: "insensitive" } },
          { phone: { contains: search, mode: "insensitive" } },
          { techId: { contains: search, mode: "insensitive" } },
          { city: { contains: search, mode: "insensitive" } },
        ],
      }),
    };

    const [data, total] = await prisma.$transaction([
      prisma.technician.findMany({
        where,
        select: technicianSelect,
        skip,
        take: limit,
        orderBy: { createdAt: "desc" },
      }),
      prisma.technician.count({ where }),
    ]);

    return {
      data: data as ITechnician[],
      meta: { total, page, limit, totalPages: Math.ceil(total / limit) },
    };
  }

  async findById(id: string): Promise<ITechnician | null> {
    return prisma.technician.findUnique({
      where: { id },
      select: technicianSelect,
    }) as Promise<ITechnician | null>;
  }

  async findByEmailOrPhone(
    email: string,
    phone: string,
    excludeId?: string,
  ): Promise<boolean> {
    const count = await prisma.technician.count({
      where: {
        OR: [{ email }, { phone }],
        ...(excludeId && { NOT: { id: excludeId } }),
      },
    });
    return count > 0;
  }

  async create(data: Prisma.TechnicianCreateInput): Promise<ITechnician> {
    return prisma.technician.create({
      data,
      select: technicianSelect,
    }) as Promise<ITechnician>;
  }

  async update(
    id: string,
    data: Prisma.TechnicianUpdateInput,
  ): Promise<ITechnician> {
    return prisma.technician.update({
      where: { id },
      data,
      select: technicianSelect,
    }) as Promise<ITechnician>;
  }

  async hardDelete(id: string): Promise<void> {
    await prisma.technician.delete({ where: { id } });
  }

  async countActiveTickets(id: string): Promise<number> {
    return prisma.ticket.count({
      where: { technicianId: id, status: { in: ["PENDING", "PARTIAL_DONE"] } },
    });
  }
}

export default new TechnicianRepository();
