// src/modules/departments/repository.mts

import { prisma } from "@/lib/prisma.mts";
import type { Prisma } from "@prisma/client.ts";
import type {
  DepartmentFilters,
  IDepartment,
  PaginatedDepartments,
} from "./interface.mts";

const departmentSelect = {
  id: true,
  name: true,
  code: true,
  isActive: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.DepartmentSelect;

type DepartmentRow = Prisma.DepartmentGetPayload<{
  select: typeof departmentSelect;
}>;

function mapDepartment(row: DepartmentRow): IDepartment {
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

class DepartmentRepository {
  async findAll(filters: DepartmentFilters): Promise<PaginatedDepartments> {
    const { skip, take, page, limit } = paginate(filters.page, filters.limit);

    const where: Prisma.DepartmentWhereInput = {
      ...(filters.isActive !== undefined && { isActive: filters.isActive }),
      ...(filters.search && {
        OR: [
          { name: { contains: filters.search, mode: "insensitive" } },
          { code: { contains: filters.search, mode: "insensitive" } },
        ],
      }),
    };

    const [rows, total] = await Promise.all([
      prisma.department.findMany({
        where,
        skip,
        take,
        orderBy: { name: "asc" },
        select: departmentSelect,
      }),
      prisma.department.count({ where }),
    ]);

    return {
      data: rows.map(mapDepartment),
      meta: {
        total,
        page,
        limit,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    };
  }

  async findAllActive(): Promise<IDepartment[]> {
    const rows = await prisma.department.findMany({
      where: { isActive: true },
      orderBy: { name: "asc" },
      select: departmentSelect,
    });
    return rows.map(mapDepartment);
  }

  async findById(id: string): Promise<IDepartment | null> {
    const row = await prisma.department.findUnique({
      where: { id },
      select: departmentSelect,
    });
    return row ? mapDepartment(row) : null;
  }

  async findByCode(
    code: string,
    excludeId?: string,
  ): Promise<IDepartment | null> {
    const row = await prisma.department.findFirst({
      where: {
        code: { equals: code, mode: "insensitive" },
        ...(excludeId ? { id: { not: excludeId } } : {}),
      },
      select: departmentSelect,
    });
    return row ? mapDepartment(row) : null;
  }

  async create(data: { name: string; code: string }): Promise<IDepartment> {
    const row = await prisma.department.create({
      data: { name: data.name, code: data.code },
      select: departmentSelect,
    });
    return mapDepartment(row);
  }

  async update(
    id: string,
    data: Partial<{ name: string; code: string; isActive: boolean }>,
  ): Promise<IDepartment> {
    const row = await prisma.department.update({
      where: { id },
      data: {
        ...(data.name !== undefined && { name: data.name }),
        ...(data.code !== undefined && { code: data.code }),
        ...(data.isActive !== undefined && { isActive: data.isActive }),
      },
      select: departmentSelect,
    });
    return mapDepartment(row);
  }

  async deactivate(id: string): Promise<IDepartment> {
    return this.update(id, { isActive: false });
  }
}

export default new DepartmentRepository();
