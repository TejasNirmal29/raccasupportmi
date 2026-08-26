// src/modules/org-roles/service.mts

import { ActorType, AuditAction, OrgRoleAudience } from "@prisma/client.ts";
import { prisma } from "@/lib/prisma.mts";
import { AppError } from "@/middlewares/error.middleware.mts";
import AuditService from "@/utils/audit.service.mts";
import type { JWTPayload } from "@/lib/jwt.mts";
import {
  CHART_ORG_ROLES,
  CHART_ROLE_GRANTS,
  CROSS_MODULE_GRANTS,
  MODULE_ACTIONS_BY_MODULE,
  MODULE_DEPENDENCY_HINTS,
  MODULE_GROUPS,
  MODULE_LABELS,
  ALL_MODULES,
  TECH_ALLOWED_MODULES,
  chartPermissionsForRole,
  normalizePermissionRow,
  permissionsToArray,
  quotationFlagsFromGrants,
  resolveTechnicianPermissions,
  resolveUserPermissions,
  type ChartRoleCode,
} from "@/lib/module-permissions.mts";
import { assertAdminDepartmentRoleCompatible, isAdminDepartmentRoleCompatible } from "@/lib/department-role-map.mts";
import orgRoleRepository, {
  type PermissionInput,
} from "./repository.mts";
import type { IOrgRole, PaginatedOrgRoles } from "./interface.mts";
import type {
  ActorOverridesDtoType,
  ActorPermQueryDtoType,
  AssignActorRoleDtoType,
  CreateOrgRoleDtoType,
  OrgRoleListQueryDtoType,
  UpdateOrgRoleDtoType,
} from "./dto.mts";

function clampTechModules(permissions: PermissionInput[]): PermissionInput[] {
  return permissions.filter((p) => TECH_ALLOWED_MODULES.has(p.module));
}

async function syncTechnicianQuotationFlags(technicianId: string) {
  const resolved = await resolveTechnicianPermissions(technicianId);
  const flags = quotationFlagsFromGrants(resolved.grants);
  await prisma.technician.update({
    where: { id: technicianId },
    data: flags,
  });
  return { resolved, flags };
}

class OrgRoleService {
  private async ensureExists(id: string): Promise<IOrgRole> {
    const role = await orgRoleRepository.findById(id);
    if (!role) throw new AppError("Org role not found", 404);
    return role;
  }

  async list(query: OrgRoleListQueryDtoType): Promise<PaginatedOrgRoles> {
    return orgRoleRepository.findAll(query);
  }

  async getById(id: string): Promise<IOrgRole> {
    return this.ensureExists(id);
  }

  /** Metadata for the Roles UI (groups, labels, chart presets). */
  getMeta() {
    return {
      modules: ALL_MODULES.map((module) => ({
        module,
        label: MODULE_LABELS[module],
        actions: [...MODULE_ACTIONS_BY_MODULE[module]],
        hint: MODULE_DEPENDENCY_HINTS[module] ?? null,
      })),
      groups: MODULE_GROUPS.map((g) => ({
        key: g.key,
        label: g.label,
        hint: g.hint ?? null,
        modules: g.modules,
        audiences: g.audiences ?? null,
      })),
      chartRoles: CHART_ORG_ROLES.map((r) => ({
        code: r.code,
        name: r.name,
        description: r.description,
        audience: r.audience,
        isSystem: r.isSystem,
      })),
      techAllowedModules: [...TECH_ALLOWED_MODULES],
      crossModuleGrants: CROSS_MODULE_GRANTS.map((rule) => ({
        id: rule.id,
        feature: rule.feature,
        when: rule.when,
        requires: rule.requires,
        requiresAny: rule.requiresAny ?? null,
        hint: rule.hint,
        navOnly: Boolean(rule.navOnly),
        whenLabel: `${MODULE_LABELS[rule.when.module]} → ${rule.when.action}`,
        requiresLabels: (rule.requires ?? []).map(
          (r) => `${MODULE_LABELS[r.module]} → ${r.action}`,
        ),
      })),
      audiences: Object.values(OrgRoleAudience),
      deletePolicy:
        "All deletes require System Admin. Org-role Delete flags are ignored and cannot be granted.",
    };
  }

  async create(dto: CreateOrgRoleDtoType, actor: JWTPayload): Promise<IOrgRole> {
    const conflict = await orgRoleRepository.findByCode(dto.code);
    if (conflict) throw new AppError("Org role code already in use", 409);

    let permissions = (dto.permissions ?? []).map((p) =>
      normalizePermissionRow(p),
    );
    if (dto.audience === OrgRoleAudience.TECHNICIAN) {
      permissions = clampTechModules(permissions);
    }

    const role = await orgRoleRepository.create({
      name: dto.name,
      code: dto.code,
      description: dto.description ?? null,
      audience: dto.audience,
      permissions,
    });

    void AuditService.log({
      action: AuditAction.ORG_ROLE_CREATED,
      entityType: "OrgRole",
      entityId: role.id,
      actorName: actor.name,
      actorType: ActorType.USER,
      performedByUserId: actor.id,
      detail: {
        name: role.name,
        code: role.code,
        audience: role.audience,
      },
    }).catch((err) => console.error("[audit] ORG_ROLE_CREATED failed:", err));

    return role;
  }

  async update(
    id: string,
    dto: UpdateOrgRoleDtoType,
    actor: JWTPayload,
  ): Promise<IOrgRole> {
    const existing = await this.ensureExists(id);

    if (dto.code) {
      const conflict = await orgRoleRepository.findByCode(dto.code, id);
      if (conflict) throw new AppError("Org role code already in use", 409);
    }

    if (existing.isSystem && dto.code && dto.code !== existing.code) {
      throw new AppError("Cannot change code of a system org role", 400);
    }

    const audience = dto.audience ?? existing.audience;
    let permissions = dto.permissions?.map((p) => normalizePermissionRow(p));
    if (permissions && audience === OrgRoleAudience.TECHNICIAN) {
      permissions = clampTechModules(permissions);
    }

    const role = await orgRoleRepository.update(
      id,
      {
        ...(dto.name !== undefined && { name: dto.name }),
        ...(dto.code !== undefined && { code: dto.code }),
        ...(dto.description !== undefined && {
          description: dto.description,
        }),
        ...(dto.audience !== undefined && { audience: dto.audience }),
        ...(dto.isActive !== undefined && { isActive: dto.isActive }),
      },
      permissions,
    );

    void AuditService.log({
      action: AuditAction.ORG_ROLE_UPDATED,
      entityType: "OrgRole",
      entityId: id,
      actorName: actor.name,
      actorType: ActorType.USER,
      performedByUserId: actor.id,
      detail: { changes: Object.keys(dto) },
    }).catch((err) => console.error("[audit] ORG_ROLE_UPDATED failed:", err));

    return role;
  }

  /** Reset a system chart role (or any role matching a chart code) to chart defaults. */
  async resetToChart(id: string, actor: JWTPayload): Promise<IOrgRole> {
    const existing = await this.ensureExists(id);
    const code = existing.code as ChartRoleCode;
    if (!CHART_ROLE_GRANTS[code]) {
      throw new AppError(
        "This role has no chart preset. Apply permissions manually.",
        400,
      );
    }

    const chartDef = CHART_ORG_ROLES.find((r) => r.code === code);
    const permissions = chartPermissionsForRole(code);
    const role = await orgRoleRepository.update(
      id,
      {
        isActive: true,
        ...(chartDef
          ? {
              audience: chartDef.audience,
              description: chartDef.description,
              name: chartDef.name,
            }
          : {}),
      },
      permissions,
    );

    void AuditService.log({
      action: AuditAction.ORG_ROLE_UPDATED,
      entityType: "OrgRole",
      entityId: id,
      actorName: actor.name,
      actorType: ActorType.USER,
      performedByUserId: actor.id,
      detail: { resetToChart: code },
    }).catch((err) => console.error("[audit] ORG_ROLE reset failed:", err));

    return role;
  }

  async deactivate(id: string, actor: JWTPayload): Promise<IOrgRole> {
    const existing = await this.ensureExists(id);
    if (!existing.isActive) {
      throw new AppError("Org role is already inactive", 400);
    }

    if (existing.isSystem) {
      throw new AppError(
        "System chart roles cannot be deactivated. Deactivate assigned users instead.",
        400,
      );
    }

    const [assignedUsers, assignedTechs] = await Promise.all([
      prisma.user.count({ where: { orgRoleId: id, isActive: true } }),
      prisma.technician.count({ where: { orgRoleId: id, isActive: true } }),
    ]);
    const assigned = assignedUsers + assignedTechs;
    if (assigned > 0) {
      throw new AppError(
        `Cannot deactivate: ${assigned} active assignee(s) still assigned to this role`,
        409,
      );
    }

    const role = await orgRoleRepository.deactivate(id);

    void AuditService.log({
      action: AuditAction.ORG_ROLE_DELETED,
      entityType: "OrgRole",
      entityId: id,
      actorName: actor.name,
      actorType: ActorType.USER,
      performedByUserId: actor.id,
      detail: { name: role.name, code: role.code, softDelete: true },
    }).catch((err) => console.error("[audit] ORG_ROLE_DELETED failed:", err));

    return role;
  }

  async assignRole(dto: AssignActorRoleDtoType, actor: JWTPayload) {
    if (dto.orgRoleId) {
      const role = await this.ensureExists(dto.orgRoleId);
      if (!role.isActive) {
        throw new AppError("Cannot assign an inactive org role", 400);
      }
      if (dto.userId) {
        if (
          role.audience !== OrgRoleAudience.ADMIN &&
          role.audience !== OrgRoleAudience.BOTH
        ) {
          throw new AppError(
            "This role is not available for admin users",
            400,
          );
        }
      }
      if (dto.technicianId) {
        if (
          role.audience !== OrgRoleAudience.TECHNICIAN &&
          role.audience !== OrgRoleAudience.BOTH
        ) {
          throw new AppError(
            "This role is not available for technicians",
            400,
          );
        }
      }
    }

    if (dto.userId) {
      const user = await prisma.user.findUnique({
        where: { id: dto.userId },
        select: {
          id: true,
          departmentId: true,
          department: { select: { code: true } },
        },
      });
      if (!user) throw new AppError("User not found", 404);

      if (dto.orgRoleId) {
        const role = await prisma.orgRole.findUnique({
          where: { id: dto.orgRoleId },
          select: { code: true },
        });
        assertAdminDepartmentRoleCompatible({
          departmentCode: user.department?.code ?? null,
          orgRoleCode: role?.code ?? null,
        });
      }

      await prisma.user.update({
        where: { id: dto.userId },
        data: { orgRoleId: dto.orgRoleId },
      });

      void AuditService.log({
        action: AuditAction.ORG_ROLE_UPDATED,
        entityType: "User",
        entityId: dto.userId,
        actorName: actor.name,
        actorType: ActorType.USER,
        performedByUserId: actor.id,
        detail: { orgRoleId: dto.orgRoleId, action: "ASSIGN_ROLE" },
      }).catch(console.error);

      const resolved = await resolveUserPermissions(dto.userId);
      return {
        userId: dto.userId,
        orgRoleId: resolved.orgRoleId,
        modulePermissions: permissionsToArray(resolved.grants),
        selfScoped: resolved.selfScoped,
      };
    }

    const tech = await prisma.technician.findUnique({
      where: { id: dto.technicianId! },
    });
    if (!tech) throw new AppError("Technician not found", 404);

    await prisma.technician.update({
      where: { id: dto.technicianId! },
      data: { orgRoleId: dto.orgRoleId },
    });

    const { resolved, flags } = await syncTechnicianQuotationFlags(
      dto.technicianId!,
    );

    void AuditService.log({
      action: AuditAction.ORG_ROLE_UPDATED,
      entityType: "Technician",
      entityId: dto.technicianId!,
      actorName: actor.name,
      actorType: ActorType.USER,
      performedByUserId: actor.id,
      detail: {
        orgRoleId: dto.orgRoleId,
        action: "ASSIGN_ROLE",
        ...flags,
      },
    }).catch(console.error);

    return {
      technicianId: dto.technicianId,
      orgRoleId: resolved.orgRoleId,
      modulePermissions: permissionsToArray(resolved.grants),
      selfScoped: true,
      ...flags,
    };
  }

  /** Give this one role to every matching active person (skip system admins). */
  async assignToEveryone(roleId: string, actor: JWTPayload) {
    const role = await this.ensureExists(roleId);
    if (!role.isActive) {
      throw new AppError("Cannot assign an inactive org role", 400);
    }

    let assigned = 0;
    let skipped = 0;

    if (
      role.audience === OrgRoleAudience.ADMIN ||
      role.audience === OrgRoleAudience.BOTH
    ) {
      const users = await prisma.user.findMany({
        where: { isActive: true, isSystemAdmin: false },
        select: {
          id: true,
          department: { select: { code: true } },
        },
      });
      const ids: string[] = [];
      for (const u of users) {
        const ok = isAdminDepartmentRoleCompatible({
          departmentCode: u.department?.code ?? null,
          orgRoleCode: role.code,
        });
        if (ok) ids.push(u.id);
        else skipped += 1;
      }
      if (ids.length) {
        await prisma.user.updateMany({
          where: { id: { in: ids } },
          data: { orgRoleId: role.id },
        });
        assigned += ids.length;
      }
    }

    if (
      role.audience === OrgRoleAudience.TECHNICIAN ||
      role.audience === OrgRoleAudience.BOTH
    ) {
      const flags = quotationFlagsFromGrants(
        Object.fromEntries(
          (role.permissions ?? []).map((p) => [
            p.module,
            {
              canView: Boolean(p.canView),
              canCreate: Boolean(p.canCreate),
              canEdit: Boolean(p.canEdit),
              canApprove: Boolean(p.canApprove),
              canDelete: false,
            },
          ]),
        ),
      );
      const result = await prisma.technician.updateMany({
        where: { isActive: true },
        data: { orgRoleId: role.id, ...flags },
      });
      assigned += result.count;
    }

    void AuditService.log({
      action: AuditAction.ORG_ROLE_UPDATED,
      entityType: "OrgRole",
      entityId: role.id,
      actorName: actor.name,
      actorType: ActorType.USER,
      performedByUserId: actor.id,
      detail: {
        action: "ASSIGN_TO_EVERYONE",
        assigned,
        skipped,
        audience: role.audience,
      },
    }).catch(console.error);

    return {
      roleId: role.id,
      roleName: role.name,
      assigned,
      skipped,
    };
  }

  async setOverrides(dto: ActorOverridesDtoType, actor: JWTPayload) {
    if (dto.userId) {
      const user = await prisma.user.findUnique({ where: { id: dto.userId } });
      if (!user) throw new AppError("User not found", 404);

      await prisma.$transaction(async (tx) => {
        await tx.actorPermissionOverride.deleteMany({
          where: { userId: dto.userId },
        });
        if (dto.overrides.length) {
          await tx.actorPermissionOverride.createMany({
            data: dto.overrides.map((o) => ({
              userId: dto.userId!,
              module: o.module,
              denyModule: o.denyModule,
              canView: o.canView ?? null,
              canCreate: o.canCreate ?? null,
              canEdit: o.canEdit ?? null,
              canApprove: o.canApprove ?? null,
            })),
          });
        }
      });

      void AuditService.log({
        action: AuditAction.ORG_ROLE_UPDATED,
        entityType: "User",
        entityId: dto.userId,
        actorName: actor.name,
        actorType: ActorType.USER,
        performedByUserId: actor.id,
        detail: {
          action: "SET_OVERRIDES",
          count: dto.overrides.length,
        },
      }).catch(console.error);

      return this.getActorEffective({ userId: dto.userId });
    }

    const tech = await prisma.technician.findUnique({
      where: { id: dto.technicianId! },
    });
    if (!tech) throw new AppError("Technician not found", 404);

    await prisma.$transaction(async (tx) => {
      await tx.actorPermissionOverride.deleteMany({
        where: { technicianId: dto.technicianId },
      });
      if (dto.overrides.length) {
        await tx.actorPermissionOverride.createMany({
          data: dto.overrides.map((o) => ({
            technicianId: dto.technicianId!,
            module: o.module,
            denyModule: o.denyModule,
            canView: o.canView ?? null,
            canCreate: o.canCreate ?? null,
            canEdit: o.canEdit ?? null,
            canApprove: o.canApprove ?? null,
          })),
        });
      }
    });

    await syncTechnicianQuotationFlags(dto.technicianId!);

    void AuditService.log({
      action: AuditAction.ORG_ROLE_UPDATED,
      entityType: "Technician",
      entityId: dto.technicianId!,
      actorName: actor.name,
      actorType: ActorType.USER,
      performedByUserId: actor.id,
      detail: {
        action: "SET_OVERRIDES",
        count: dto.overrides.length,
      },
    }).catch(console.error);

    return this.getActorEffective({ technicianId: dto.technicianId });
  }

  async getActorEffective(query: ActorPermQueryDtoType) {
    if (query.userId) {
      const user = await prisma.user.findUnique({
        where: { id: query.userId },
        select: {
          id: true,
          name: true,
          orgRoleId: true,
          departmentId: true,
          department: {
            select: { id: true, name: true, code: true },
          },
          orgRole: {
            select: {
              id: true,
              code: true,
              name: true,
              audience: true,
              description: true,
            },
          },
          permissionOverrides: {
            select: {
              id: true,
              module: true,
              denyModule: true,
              canView: true,
              canCreate: true,
              canEdit: true,
              canApprove: true,
            },
            orderBy: { module: "asc" },
          },
        },
      });
      if (!user) throw new AppError("User not found", 404);

      const resolved = await resolveUserPermissions(query.userId);
      return {
        userId: user.id,
        name: user.name,
        orgRoleId: user.orgRoleId,
        orgRoleName: user.orgRole?.name ?? null,
        orgRoleCode: user.orgRole?.code ?? null,
        departmentId: user.departmentId,
        department: user.department,
        role: user.orgRole,
        overrides: user.permissionOverrides,
        overridesApplied: user.permissionOverrides.length,
        modulePermissions: permissionsToArray(resolved.grants),
        resolved: {
          ...resolved,
          modulePermissions: permissionsToArray(resolved.grants),
        },
      };
    }

    const tech = await prisma.technician.findUnique({
      where: { id: query.technicianId! },
      select: {
        id: true,
        fullName: true,
        techId: true,
        orgRoleId: true,
        orgRole: {
          select: {
            id: true,
            code: true,
            name: true,
            audience: true,
            description: true,
          },
        },
        permissionOverrides: {
          select: {
            id: true,
            module: true,
            denyModule: true,
            canView: true,
            canCreate: true,
            canEdit: true,
            canApprove: true,
          },
          orderBy: { module: "asc" },
        },
      },
    });
    if (!tech) throw new AppError("Technician not found", 404);

    const resolved = await resolveTechnicianPermissions(query.technicianId!);
    return {
      technicianId: tech.id,
      techId: tech.techId,
      name: tech.fullName,
      role: tech.orgRole,
      overrides: tech.permissionOverrides,
      resolved: {
        ...resolved,
        modulePermissions: permissionsToArray(resolved.grants),
      },
      ...quotationFlagsFromGrants(resolved.grants),
    };
  }

  async listAssignees(roleId: string) {
    await this.ensureExists(roleId);

    const [users, technicians] = await Promise.all([
      prisma.user.findMany({
        where: { orgRoleId: roleId },
        select: {
          id: true,
          name: true,
          email: true,
          isActive: true,
          role: true,
        },
        orderBy: { name: "asc" },
      }),
      prisma.technician.findMany({
        where: { orgRoleId: roleId },
        select: {
          id: true,
          techId: true,
          fullName: true,
          email: true,
          isActive: true,
        },
        orderBy: { fullName: "asc" },
      }),
    ]);

    return { users, technicians };
  }
}

export default new OrgRoleService();
