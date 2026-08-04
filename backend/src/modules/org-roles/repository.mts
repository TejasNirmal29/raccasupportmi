// src/modules/org-roles/repository.mts

import { prisma } from "@/lib/prisma.mts";
import type { AppModule, OrgRoleAudience, Prisma } from "@prisma/client.ts";
import { OrgRoleAudience as Audience } from "@prisma/client.ts";
import { TECH_ALLOWED_MODULES } from "@/lib/module-permissions.mts";
import type {
  IOrgRole,
  IOrgRolePermission,
  OrgRoleFilters,
  PaginatedOrgRoles,
} from "./interface.mts";

const permissionSelect = {
  id: true,
  module: true,
  canView: true,
  canCreate: true,
  canEdit: true,
  canApprove: true,
  canDelete: true,
} satisfies Prisma.OrgRolePermissionSelect;

const orgRoleSelect = {
  id: true,
  code: true,
  name: true,
  description: true,
  audience: true,
  isSystem: true,
  isActive: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.OrgRoleSelect;

const orgRoleWithPermsSelect = {
  ...orgRoleSelect,
  permissions: { select: permissionSelect, orderBy: { module: "asc" as const } },
};

type OrgRoleRow = Prisma.OrgRoleGetPayload<{ select: typeof orgRoleSelect }>;
type OrgRoleWithPermsRow = Prisma.OrgRoleGetPayload<{
  select: typeof orgRoleWithPermsSelect;
}>;

function mapPermission(
  row: Prisma.OrgRolePermissionGetPayload<{ select: typeof permissionSelect }>,
): IOrgRolePermission {
  return { ...row };
}

function mapRole(row: OrgRoleRow): IOrgRole {
  return { ...row };
}

function mapRoleWithPerms(row: OrgRoleWithPermsRow): IOrgRole {
  return {
    ...row,
    permissions: row.permissions.map(mapPermission),
  };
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

/** When filtering ADMIN/TECHNICIAN, also include BOTH-audience roles. */
function audienceWhere(
  audience?: OrgRoleAudience,
): Prisma.OrgRoleWhereInput | undefined {
  if (!audience) return undefined;
  if (audience === Audience.BOTH) return { audience: Audience.BOTH };
  return { audience: { in: [audience, Audience.BOTH] } };
}

export type PermissionInput = {
  module: AppModule;
  canView: boolean;
  canCreate: boolean;
  canEdit: boolean;
  canApprove: boolean;
  canDelete: boolean;
};

function clampPermissionsForAudience(
  permissions: PermissionInput[],
  audience: OrgRoleAudience,
): PermissionInput[] {
  if (audience !== Audience.TECHNICIAN) return permissions;
  return permissions.filter((p) => TECH_ALLOWED_MODULES.has(p.module));
}

class OrgRoleRepository {
  async findAll(filters: OrgRoleFilters): Promise<PaginatedOrgRoles> {
    const { skip, take, page, limit } = paginate(filters.page, filters.limit);

    const where: Prisma.OrgRoleWhereInput = {
      ...(filters.isActive !== undefined && { isActive: filters.isActive }),
      ...audienceWhere(filters.audience),
      ...(filters.search && {
        OR: [
          { name: { contains: filters.search, mode: "insensitive" } },
          { code: { contains: filters.search, mode: "insensitive" } },
        ],
      }),
    };

    const [rows, total] = await Promise.all([
      prisma.orgRole.findMany({
        where,
        skip,
        take,
        orderBy: [{ isSystem: "desc" }, { name: "asc" }],
        select: {
          ...orgRoleSelect,
          _count: {
            select: {
              users: { where: { isActive: true } },
              technicians: { where: { isActive: true } },
              permissions: {
                where: {
                  OR: [
                    { canView: true },
                    { canCreate: true },
                    { canEdit: true },
                    { canApprove: true },
                  ],
                },
              },
            },
          },
        },
      }),
      prisma.orgRole.count({ where }),
    ]);

    return {
      data: rows.map(({ _count, ...rest }) => ({
        ...mapRole(rest),
        grantedModuleCount: _count.permissions,
        assignedUserCount: _count.users,
        assignedTechnicianCount: _count.technicians,
      })),
      meta: {
        total,
        page,
        limit,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    };
  }

  async findById(id: string): Promise<IOrgRole | null> {
    const row = await prisma.orgRole.findUnique({
      where: { id },
      select: orgRoleWithPermsSelect,
    });
    return row ? mapRoleWithPerms(row) : null;
  }

  async findByCode(code: string, excludeId?: string): Promise<IOrgRole | null> {
    const row = await prisma.orgRole.findFirst({
      where: {
        code: { equals: code, mode: "insensitive" },
        ...(excludeId ? { id: { not: excludeId } } : {}),
      },
      select: orgRoleSelect,
    });
    return row ? mapRole(row) : null;
  }

  async create(data: {
    name: string;
    code: string;
    description?: string | null;
    audience: OrgRoleAudience;
    permissions: PermissionInput[];
  }): Promise<IOrgRole> {
    const permissions = clampPermissionsForAudience(
      data.permissions,
      data.audience,
    );
    const row = await prisma.orgRole.create({
      data: {
        name: data.name,
        code: data.code,
        description: data.description ?? null,
        audience: data.audience,
        isSystem: false,
        permissions: {
          create: permissions.map((p) => ({
            module: p.module,
            canView: p.canView,
            canCreate: p.canCreate,
            canEdit: p.canEdit,
            canApprove: p.canApprove,
            canDelete: p.canDelete,
          })),
        },
      },
      select: orgRoleWithPermsSelect,
    });
    return mapRoleWithPerms(row);
  }

  async update(
    id: string,
    data: Partial<{
      name: string;
      code: string;
      description: string | null;
      audience: OrgRoleAudience;
      isActive: boolean;
    }>,
    permissions?: PermissionInput[],
  ): Promise<IOrgRole> {
    const row = await prisma.$transaction(async (tx) => {
      if (permissions) {
        const existing = await tx.orgRole.findUnique({
          where: { id },
          select: { audience: true },
        });
        const audience = data.audience ?? existing?.audience ?? Audience.ADMIN;
        const clamped = clampPermissionsForAudience(permissions, audience);

        await tx.orgRolePermission.deleteMany({ where: { roleId: id } });
        if (clamped.length) {
          await tx.orgRolePermission.createMany({
            data: clamped.map((p) => ({
              roleId: id,
              module: p.module,
              canView: p.canView,
              canCreate: p.canCreate,
              canEdit: p.canEdit,
              canApprove: p.canApprove,
              canDelete: p.canDelete,
            })),
          });
        }
      }

      return tx.orgRole.update({
        where: { id },
        data: {
          ...(data.name !== undefined && { name: data.name }),
          ...(data.code !== undefined && { code: data.code }),
          ...(data.description !== undefined && {
            description: data.description,
          }),
          ...(data.audience !== undefined && { audience: data.audience }),
          ...(data.isActive !== undefined && { isActive: data.isActive }),
        },
        select: orgRoleWithPermsSelect,
      });
    });
    return mapRoleWithPerms(row);
  }

  async deactivate(id: string): Promise<IOrgRole> {
    return this.update(id, { isActive: false });
  }
}

export default new OrgRoleRepository();
