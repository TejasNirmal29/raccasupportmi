// src/modules/branches/repository.mts

import { prisma } from "@/lib/prisma.mts";
import type { Prisma } from "@prisma/client.ts";
import type { BranchFilters, IBranch, PaginatedBranches } from "./interface.mts";

const branchSelect = {
  id: true,
  name: true,
  code: true,
  city: true,
  state: true,
  pincode: true,
  gstin: true,
  address: true,
  phone: true,
  isActive: true,
  isDefault: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.BranchSelect;

type BranchRow = Prisma.BranchGetPayload<{ select: typeof branchSelect }>;

function mapBranch(row: BranchRow): IBranch {
  return { ...row };
}

function paginate(page = 1, limit = 25) {
  const safePage = Math.max(1, page);
  const safeLimit = Math.max(1, limit);
  return {
    skip: (safePage - 1) * safeLimit,
    take: safeLimit,
    page: safePage,
    limit: safeLimit,
  };
}

class BranchRepository {
  async findAll(filters: BranchFilters): Promise<PaginatedBranches> {
    const { skip, take, page, limit } = paginate(filters.page, filters.limit);

    const where: Prisma.BranchWhereInput = {
      ...(filters.isActive !== undefined && { isActive: filters.isActive }),
      ...(filters.search && {
        OR: [
          { name: { contains: filters.search, mode: "insensitive" } },
          { code: { contains: filters.search, mode: "insensitive" } },
          { city: { contains: filters.search, mode: "insensitive" } },
        ],
      }),
    };

    const [rows, total] = await Promise.all([
      prisma.branch.findMany({
        where,
        skip,
        take,
        orderBy: [{ isDefault: "desc" }, { name: "asc" }],
        select: branchSelect,
      }),
      prisma.branch.count({ where }),
    ]);

    return {
      data: rows.map(mapBranch),
      meta: { total, page, limit, totalPages: Math.max(1, Math.ceil(total / limit)) },
    };
  }

  async findAllActive(): Promise<IBranch[]> {
    const rows = await prisma.branch.findMany({
      where: { isActive: true },
      orderBy: [{ isDefault: "desc" }, { name: "asc" }],
      select: branchSelect,
    });
    return rows.map(mapBranch);
  }

  async findManyByIds(ids: string[]): Promise<IBranch[]> {
    if (!ids.length) return [];
    const rows = await prisma.branch.findMany({
      where: { id: { in: ids } },
      orderBy: [{ isDefault: "desc" }, { name: "asc" }],
      select: branchSelect,
    });
    return rows.map(mapBranch);
  }

  async findById(id: string): Promise<IBranch | null> {
    const row = await prisma.branch.findUnique({
      where: { id },
      select: branchSelect,
    });
    return row ? mapBranch(row) : null;
  }

  async findByCode(code: string, excludeId?: string): Promise<IBranch | null> {
    const row = await prisma.branch.findFirst({
      where: {
        code: { equals: code, mode: "insensitive" },
        ...(excludeId ? { id: { not: excludeId } } : {}),
      },
      select: branchSelect,
    });
    return row ? mapBranch(row) : null;
  }

  async countActive(excludeId?: string): Promise<number> {
    return prisma.branch.count({
      where: {
        isActive: true,
        ...(excludeId ? { id: { not: excludeId } } : {}),
      },
    });
  }

  async create(
    data: {
      name: string;
      code: string;
      city?: string | null;
      state?: string | null;
      pincode?: string | null;
      gstin?: string | null;
      address?: string | null;
      phone?: string | null;
      isDefault: boolean;
    },
  ): Promise<IBranch> {
    const row = await prisma.$transaction(async (tx) => {
      if (data.isDefault) {
        await tx.branch.updateMany({
          where: { isDefault: true },
          data: { isDefault: false },
        });
      }
      return tx.branch.create({
        data: {
          name: data.name,
          code: data.code,
          city: data.city ?? null,
          state: data.state ?? null,
          pincode: data.pincode ?? null,
          gstin: data.gstin ?? null,
          address: data.address ?? null,
          phone: data.phone ?? null,
          isDefault: data.isDefault,
        },
        select: branchSelect,
      });
    });
    return mapBranch(row);
  }

  async update(
    id: string,
    data: Partial<{
      name: string;
      code: string;
      city: string | null;
      state: string | null;
      pincode: string | null;
      gstin: string | null;
      address: string | null;
      phone: string | null;
      isDefault: boolean;
      isActive: boolean;
    }>,
  ): Promise<IBranch> {
    const row = await prisma.$transaction(async (tx) => {
      if (data.isDefault === true) {
        await tx.branch.updateMany({
          where: { isDefault: true, id: { not: id } },
          data: { isDefault: false },
        });
      }
      return tx.branch.update({
        where: { id },
        data: {
          ...(data.name !== undefined && { name: data.name }),
          ...(data.code !== undefined && { code: data.code }),
          ...(data.city !== undefined && { city: data.city }),
          ...(data.state !== undefined && { state: data.state }),
          ...(data.pincode !== undefined && { pincode: data.pincode }),
          ...(data.gstin !== undefined && { gstin: data.gstin }),
          ...(data.address !== undefined && { address: data.address }),
          ...(data.phone !== undefined && { phone: data.phone }),
          ...(data.isDefault !== undefined && { isDefault: data.isDefault }),
          ...(data.isActive !== undefined && { isActive: data.isActive }),
        },
        select: branchSelect,
      });
    });
    return mapBranch(row);
  }

  async setDefault(id: string): Promise<IBranch> {
    const row = await prisma.$transaction(async (tx) => {
      await tx.branch.updateMany({
        where: { isDefault: true, id: { not: id } },
        data: { isDefault: false },
      });
      return tx.branch.update({
        where: { id },
        data: { isDefault: true },
        select: branchSelect,
      });
    });
    return mapBranch(row);
  }

  async deactivate(id: string): Promise<IBranch> {
    const row = await prisma.branch.update({
      where: { id },
      data: { isActive: false },
      select: branchSelect,
    });
    return mapBranch(row);
  }

  // ── User membership ──────────────────────────────────────────────────────

  async findUser(userId: string) {
    return prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, name: true, email: true, role: true },
    });
  }

  async findUserBranches(userId: string) {
    return prisma.userBranch.findMany({
      where: { userId },
      include: {
        branch: { select: { id: true, name: true, code: true, isActive: true } },
      },
      orderBy: { createdAt: "asc" },
    });
  }

  // ── Technician membership ────────────────────────────────────────────────

  async findTechnician(technicianId: string) {
    return prisma.technician.findUnique({
      where: { id: technicianId },
      select: { id: true, techId: true, fullName: true, email: true },
    });
  }

  async findTechnicianBranches(technicianId: string) {
    return prisma.technicianBranch.findMany({
      where: { technicianId },
      include: {
        branch: { select: { id: true, name: true, code: true, isActive: true } },
      },
      orderBy: { createdAt: "asc" },
    });
  }
}

export default new BranchRepository();
