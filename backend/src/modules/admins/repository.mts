import { prisma } from "@/lib/prisma.mts";
import { Prisma, Role } from "@prisma/client.ts";
import type { IAdmin, AdminFilters, PaginatedAdmins } from "./interface.mts";

export const adminSelect = {
  id: true,
  name: true,
  email: true,
  phone: true,
  role: true,
  superAdminLevel: true,
  isSystemAdmin: true,
  designation: true,
  quotationCanCreate: true,
  quotationCanEdit: true,
  quotationCanApprove: true,
  quotationCanExport: true,
  quotationCanDelete: true,
  quotationViewOnly: true,
  dob: true,
  isActive: true,
  canViewAllBranches: true,
  departmentId: true,
  orgRoleId: true,
  department: {
    select: { id: true, name: true, code: true },
  },
  orgRole: {
    select: { id: true, name: true, code: true },
  },
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.UserSelect;

class AdminRepository {
  async findAll(filters: AdminFilters): Promise<PaginatedAdmins> {
    const { page, limit, search, isActive } = filters;
    const skip = (page - 1) * limit;

    const where: Prisma.UserWhereInput = {
      role: Role.SUPER_ADMIN,
      ...(isActive !== undefined && { isActive }),
      ...(search && {
        OR: [
          { name: { contains: search, mode: "insensitive" } },
          { email: { contains: search, mode: "insensitive" } },
          { phone: { contains: search, mode: "insensitive" } },
        ],
      }),
    };

    const [data, total] = await prisma.$transaction([
      prisma.user.findMany({
        where,
        select: adminSelect,
        skip,
        take: limit,
        orderBy: { createdAt: "desc" },
      }),
      prisma.user.count({ where }),
    ]);

    return {
      data: data as IAdmin[],
      meta: { total, page, limit, totalPages: Math.ceil(total / limit) },
    };
  }

  async findById(id: string): Promise<IAdmin | null> {
    return prisma.user.findFirst({
      where: { id, role: Role.SUPER_ADMIN },
      select: adminSelect,
    }) as Promise<IAdmin | null>;
  }

  async findByEmailOrPhone(
    email: string,
    phone: string,
    excludeId?: string,
  ): Promise<boolean> {
    const count = await prisma.user.count({
      where: {
        OR: [{ email }, { phone }],
        ...(excludeId && { NOT: { id: excludeId } }),
      },
    });
    return count > 0;
  }

  async create(data: Prisma.UserCreateInput): Promise<IAdmin> {
    return prisma.user.create({ data, select: adminSelect }) as Promise<IAdmin>;
  }

  async update(id: string, data: Prisma.UserUpdateInput): Promise<IAdmin> {
    return prisma.user.update({
      where: { id },
      data,
      select: adminSelect,
    }) as Promise<IAdmin>;
  }

  async hardDelete(id: string): Promise<void> {
    await prisma.user.delete({ where: { id } });
  }
}

export default new AdminRepository();
