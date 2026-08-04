import { prisma } from "@/lib/prisma.mts";
import { Prisma } from "@prisma/client.ts";
import type {
  ITechnician,
  TechnicianFilters,
  PaginatedTechnicians,
} from "./interface.mts";

export const technicianSelect = {
  id: true,
  techId: true,
  fullName: true,
  phone: true,
  email: true,
  city: true,
  panNumber: true,
  dob: true,
  address: true,
  isActive: true,
  joinDate: true,
  createdAt: true,
  updatedAt: true,
  quotationCanCreate: true,
  quotationCanEdit: true,
  quotationCanExport: true,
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

  async create(data: {
    techId: string;
    fullName: string;
    phone: string;
    email: string;
    city: string;
    panNumber?: string;
    address?: string;
    dob?: Date;
    passwordHash: string;
  }): Promise<ITechnician> {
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
  async findAllByEmailsOrPhones(
    emails: string[],
    phones: string[],
  ): Promise<{ email: string; phone: string }[]> {
    return prisma.technician.findMany({
      where: { OR: [{ email: { in: emails } }, { phone: { in: phones } }] },
      select: { email: true, phone: true },
    });
  }

  async bulkCreate(
    records: {
      techId: string;
      fullName: string;
      phone: string;
      email: string;
      city: string;
      panNumber?: string;
      address?: string;
      passwordHash: string;
      joinDate: Date;
      dob?: Date;
    }[],
  ): Promise<{ count: number }> {
    return prisma.technician.createMany({
      data: records,
      skipDuplicates: false,
    });
  }
}

export default new TechnicianRepository();
