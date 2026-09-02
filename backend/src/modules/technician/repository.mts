import { prisma } from "@/lib/prisma.mts";
import { phoneDigitsForSearch } from "@/lib/phone.mts";
import { Prisma } from "@prisma/client.ts";
import type {
  ITechnician,
  ITechnicianBranch,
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
  exitDate: true,
  createdAt: true,
  updatedAt: true,
  quotationCanCreate: true,
  quotationCanEdit: true,
  quotationCanExport: true,
  orgRoleId: true,
  canViewAllBranches: true,
  orgRole: {
    select: { id: true, name: true, code: true, audience: true },
  },
  technicianBranches: {
    select: {
      isPrimary: true,
      branch: { select: { id: true, name: true, code: true } },
    },
    orderBy: [{ isPrimary: "desc" }, { createdAt: "asc" }],
  },
} satisfies Prisma.TechnicianSelect;

function mapTechnician(
  row: Prisma.TechnicianGetPayload<{ select: typeof technicianSelect }>,
): ITechnician {
  const { technicianBranches, ...rest } = row;
  const branches: ITechnicianBranch[] = (technicianBranches ?? []).map((tb) => ({
    id: tb.branch.id,
    name: tb.branch.name,
    code: tb.branch.code,
    isPrimary: tb.isPrimary,
  }));
  return { ...rest, branches };
}

function buildTechnicianSearchOr(
  search: string,
): Prisma.TechnicianWhereInput[] {
  const trimmed = search.trim();
  const phoneDigits = phoneDigitsForSearch(trimmed);
  const or: Prisma.TechnicianWhereInput[] = [
    { fullName: { contains: trimmed, mode: "insensitive" } },
    { email: { contains: trimmed, mode: "insensitive" } },
    { techId: { contains: trimmed, mode: "insensitive" } },
    { city: { contains: trimmed, mode: "insensitive" } },
    { orgRole: { name: { contains: trimmed, mode: "insensitive" } } },
    { orgRole: { code: { contains: trimmed, mode: "insensitive" } } },
  ];
  if (phoneDigits) {
    or.push({ phone: { contains: phoneDigits } });
  } else {
    or.push({ phone: { contains: trimmed, mode: "insensitive" } });
  }
  return or;
}

function buildWhere(filters: TechnicianFilters): Prisma.TechnicianWhereInput {
  const { search, city, isActive, hasExitDate, branchId, orgRoleId } = filters;
  return {
    ...(isActive !== undefined && { isActive }),
    ...(hasExitDate === true && { exitDate: { not: null } }),
    ...(hasExitDate === false && { exitDate: null }),
    ...(city && { city: { contains: city, mode: "insensitive" } }),
    ...(orgRoleId && { orgRoleId }),
    ...(branchId !== undefined && {
      technicianBranches: {
        some: {
          branchId:
            typeof branchId === "string" ? branchId : { in: branchId.in },
        },
      },
    }),
    ...(search && {
      OR: buildTechnicianSearchOr(search),
    }),
  };
}

class TechnicianRepository {
  async getOptions(
    branchId?: string | { in: string[] },
    q?: string,
    limit = 200,
  ) {
    const term = q?.trim();
    const where: Prisma.TechnicianWhereInput = {
      isActive: true,
      ...(branchId !== undefined && {
        technicianBranches: {
          some: {
            branchId:
              typeof branchId === "string" ? branchId : { in: branchId.in },
          },
        },
      }),
      ...(term
        ? {
            OR: [
              { fullName: { contains: term, mode: "insensitive" } },
              { techId: { contains: term, mode: "insensitive" } },
              { phone: { contains: term } },
              { email: { contains: term, mode: "insensitive" } },
            ],
          }
        : {}),
    };
    return prisma.technician.findMany({
      where,
      select: {
        id: true,
        fullName: true,
        techId: true,
      },
      orderBy: { fullName: "asc" },
      take: limit,
    });
  }

  async findAll(filters: TechnicianFilters): Promise<PaginatedTechnicians> {
    const { page, limit } = filters;
    const skip = (page - 1) * limit;
    const where = buildWhere(filters);

    const [rows, total] = await Promise.all([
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
      data: rows.map(mapTechnician),
      meta: { total, page, limit, totalPages: Math.ceil(total / limit) },
    };
  }

  async findById(id: string): Promise<ITechnician | null> {
    const row = await prisma.technician.findUnique({
      where: { id },
      select: technicianSelect,
    });
    return row ? mapTechnician(row) : null;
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
    const row = await prisma.technician.create({
      data,
      select: technicianSelect,
    });
    return mapTechnician(row);
  }

  async update(
    id: string,
    data: Prisma.TechnicianUpdateInput,
  ): Promise<ITechnician> {
    const row = await prisma.technician.update({
      where: { id },
      data,
      select: technicianSelect,
    });
    return mapTechnician(row);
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

  async findIdsByEmails(
    emails: string[],
  ): Promise<{ id: string; email: string; city: string }[]> {
    return prisma.technician.findMany({
      where: { email: { in: emails } },
      select: { id: true, email: true, city: true },
    });
  }
}

export default new TechnicianRepository();
