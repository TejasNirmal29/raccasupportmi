import { prisma } from "@/lib/prisma.mts";
import BcryptService from "@/lib/brcypt.mts";
import { AppError } from "@/middlewares/error.middleware.mts";
import AuditService from "@/utils/audit.service.mts";
import { AuditAction, ActorType, OrgRoleAudience } from "@prisma/client.ts";
import technicianRepository from "./repository.mts";
import type {
  CreateTechnicianDtoType,
  UpdateTechnicianDtoType,
  UpdateTechnicianProfileDtoType,
  TechnicianListQueryDtoType,
  TechnicianOptionsQueryDtoType,
  BulkCreateTechnicianDtoType,
  BulkSendCredentialsDtoType,
} from "./dto.mts";
import type { JWTPayload } from "@/lib/jwt.mts";
import type { ITechnician, TechnicianFilters } from "./interface.mts";
import { Prisma } from "@prisma/client.ts";
import MailService from "@/utils/mailer.mts";
import {
  ensureTechnicianPrimaryBranch,
  resolveBranchFilter,
  resolveCreateBranchId,
  canViewAllBranches,
  getUserBranchIds,
  getTechnicianBranchIds,
} from "@/lib/branch-scope.mts";
import {
  quotationFlagsFromGrants,
  resolveTechnicianPermissions,
} from "@/lib/module-permissions.mts";

async function syncQuotationFlagsFromRole(technicianId: string) {
  const resolved = await resolveTechnicianPermissions(technicianId);
  const flags = quotationFlagsFromGrants(resolved.grants);
  await prisma.technician.update({
    where: { id: technicianId },
    data: flags,
  });
  return flags;
}

/** Ensure assigned role is for technicians (TECHNICIAN or BOTH). */
async function assertAssignableTechnicianRole(orgRoleId: string) {
  const role = await prisma.orgRole.findFirst({
    where: { id: orgRoleId, isActive: true },
    select: { id: true, audience: true, name: true },
  });
  if (!role) throw new AppError("Org role not found or inactive", 404);
  if (
    role.audience !== OrgRoleAudience.TECHNICIAN &&
    role.audience !== OrgRoleAudience.BOTH
  ) {
    throw new AppError(
      `Role "${role.name}" is an admin role and cannot be assigned to technicians`,
      400,
    );
  }
  return role;
}

function applyBranchFilter(
  filters: TechnicianFilters,
  branchFilter: Awaited<ReturnType<typeof resolveBranchFilter>>,
): TechnicianFilters {
  if (!("branchId" in branchFilter)) return filters;
  return { ...filters, branchId: branchFilter.branchId };
}

class TechnicianService {
  async getOptions(query: TechnicianOptionsQueryDtoType, actor: JWTPayload) {
    const branchFilter = await resolveBranchFilter(actor, query.branchId);
    const branchId =
      "branchId" in branchFilter ? branchFilter.branchId : undefined;
    return technicianRepository.getOptions(branchId, query.q, query.limit);
  }

  async getAll(query: TechnicianListQueryDtoType, actor: JWTPayload) {
    const branchFilter = await resolveBranchFilter(actor, query.branchId);
    const { branchId: _ignored, ...rest } = query;
    return technicianRepository.findAll(applyBranchFilter(rest, branchFilter));
  }

  async getById(id: string, actor?: JWTPayload) {
    const tech = await technicianRepository.findById(id);
    if (!tech) throw new AppError("Technician not found", 404);

    if (actor?.role === "SUPER_ADMIN") {
      const viewAll = await canViewAllBranches(actor);
      if (!viewAll) {
        const allowed = await getUserBranchIds(actor.id);
        const techBranchIds = (tech.branches ?? []).map((b) => b.id);
        if (!techBranchIds.some((bid) => allowed.includes(bid))) {
          throw new AppError("Technician not found", 404);
        }
      }
    } else if (actor?.role === "TECHNICIAN") {
      // Self always allowed; others only if they share a branch
      if (actor.id !== id) {
        const myBranches = await getTechnicianBranchIds(actor.id);
        const theirBranches = (tech.branches ?? []).map((b) => b.id);
        if (
          !myBranches.length ||
          !theirBranches.some((bid) => myBranches.includes(bid))
        ) {
          throw new AppError("Technician not found", 404);
        }
      }
    }

    return tech;
  }

  async create(dto: CreateTechnicianDtoType, actor: JWTPayload, ip?: string) {
    const exists = await technicianRepository.findByEmailOrPhone(
      dto.email,
      dto.phone,
    );
    if (exists) throw new AppError("Email or phone already in use", 409);
    if (dto.orgRoleId) {
      await assertAssignableTechnicianRole(dto.orgRoleId);
    }
    if (dto.canViewAllBranches && !actor.isSystemAdmin) {
      throw new AppError(
        "Only system administrators can grant company-wide branch access",
        403,
      );
    }
    const passwordHash = await BcryptService.hashPassword(dto.password);

    const tech = await prisma.$transaction(async (tx) => {
      const counter = await tx.idCounter.upsert({
        where: { prefix: "TECH" },
        update: { lastValue: { increment: 1 } },
        create: { prefix: "TECH", lastValue: 1 },
        select: { lastValue: true },
      });
      const techId = `TECH-${String(counter.lastValue).padStart(4, "0")}`;

      return tx.technician.create({
        data: {
          techId,
          fullName: dto.fullName,
          phone: dto.phone,
          email: dto.email,
          city: dto.city,
          panNumber: dto.panNumber,
          address: dto.address,
          passwordHash,
          joinDate: dto.joinDate,
          dob: dto.dob,
          quotationCanCreate: dto.quotationCanCreate ?? false,
          quotationCanEdit: dto.quotationCanEdit ?? false,
          quotationCanExport: dto.quotationCanExport ?? false,
          canViewAllBranches: dto.canViewAllBranches ?? false,
          ...(dto.orgRoleId
            ? { orgRole: { connect: { id: dto.orgRoleId } } }
            : {}),
        },
      });
    });

    let branchIds = dto.branchIds?.length ? [...dto.branchIds] : null;
    if (dto.canViewAllBranches) {
      // Company-wide: still need at least a primary membership for creates
      if (!branchIds) {
        const fallback = await resolveCreateBranchId(actor, null);
        branchIds = [fallback];
      }
    } else if (!branchIds) {
      const fallback = await resolveCreateBranchId(actor, null);
      branchIds = [fallback];
    } else {
      // Validate each branch is accessible
      for (const bid of branchIds) {
        await resolveCreateBranchId(actor, bid);
      }
    }
    const primary =
      dto.primaryBranchId && branchIds.includes(dto.primaryBranchId)
        ? dto.primaryBranchId
        : branchIds[0];
    await ensureTechnicianPrimaryBranch(tech.id, branchIds, primary);

    if (dto.orgRoleId) {
      await syncQuotationFlagsFromRole(tech.id);
    }

    void AuditService.log({
      action: AuditAction.TECHNICIAN_CREATED,
      entityType: "Technician",
      entityId: tech.id,
      actorName: actor.name,
      actorType: ActorType.USER,
      detail: {
        techId: tech.techId,
        email: tech.email,
        branchIds,
        orgRoleId: dto.orgRoleId ?? null,
      },
      ipAddress: ip,
    }).catch(console.error);

    return technicianRepository.findById(tech.id);
  }

  async update(
    id: string,
    dto: UpdateTechnicianDtoType,
    actor: JWTPayload,
    ip?: string,
  ) {
    await this.getById(id, actor);

    if (dto.orgRoleId) {
      await assertAssignableTechnicianRole(dto.orgRoleId);
    }

    if (dto.canViewAllBranches !== undefined && !actor.isSystemAdmin) {
      throw new AppError(
        "Only system administrators can change company-wide branch access",
        403,
      );
    }

    if (dto.email || dto.phone) {
      const conflict = await technicianRepository.findByEmailOrPhone(
        dto.email ?? "",
        dto.phone ?? "",
        id,
      );
      if (conflict) throw new AppError("Email or phone already in use", 409);
    }

    const updateData: Prisma.TechnicianUpdateInput = {
      ...(dto.fullName !== undefined && { fullName: dto.fullName }),
      ...(dto.phone !== undefined && { phone: dto.phone }),
      ...(dto.email !== undefined && { email: dto.email }),
      ...(dto.city !== undefined && { city: dto.city }),
      ...(dto.panNumber !== undefined && { panNumber: dto.panNumber ?? null }),
      ...(dto.address !== undefined && { address: dto.address ?? null }),
      ...(dto.joinDate !== undefined && { joinDate: dto.joinDate }),
      ...(dto.dob !== undefined && { dob: dto.dob ?? null }),
      ...(dto.quotationCanCreate !== undefined && {
        quotationCanCreate: dto.quotationCanCreate,
      }),
      ...(dto.quotationCanEdit !== undefined && {
        quotationCanEdit: dto.quotationCanEdit,
      }),
      ...(dto.quotationCanExport !== undefined && {
        quotationCanExport: dto.quotationCanExport,
      }),
      ...(dto.orgRoleId !== undefined && {
        orgRole: dto.orgRoleId
          ? { connect: { id: dto.orgRoleId } }
          : { disconnect: true },
      }),
      ...(dto.canViewAllBranches !== undefined && {
        canViewAllBranches: dto.canViewAllBranches,
      }),
    };

    if (dto.password) {
      updateData.passwordHash = await BcryptService.hashPassword(dto.password);
      // Rotate tokenVersion on password change to invalidate existing sessions
      updateData.tokenVersion = { increment: 1 };
    }

    const privilegeChanged =
      dto.quotationCanCreate !== undefined ||
      dto.quotationCanEdit !== undefined ||
      dto.quotationCanExport !== undefined ||
      dto.orgRoleId !== undefined ||
      dto.canViewAllBranches !== undefined;
    if (privilegeChanged) {
      updateData.tokenVersion = { increment: 1 };
    }

    const updated = await technicianRepository.update(id, updateData);

    if (dto.orgRoleId !== undefined) {
      await syncQuotationFlagsFromRole(id);
    }

    if (dto.branchIds?.length) {
      if (actor.role !== "SUPER_ADMIN") {
        throw new AppError(
          "Only administrators can update technician branch memberships",
          403,
        );
      }
      await ensureTechnicianPrimaryBranch(
        id,
        dto.branchIds,
        dto.primaryBranchId ?? dto.branchIds[0],
      );
    }

    void AuditService.log({
      action: AuditAction.TECHNICIAN_UPDATED,
      entityType: "Technician",
      entityId: id,
      actorName: actor.name,
      actorType: ActorType.USER,
      detail: { fields: Object.keys(dto) },
      ipAddress: ip,
    }).catch(console.error);

    return dto.orgRoleId !== undefined
      ? technicianRepository.findById(id)
      : updated;
  }

  async updateProfile(
    id: string,
    dto: UpdateTechnicianProfileDtoType,
    actor: JWTPayload,
    ip?: string,
  ) {
    // Only allow technicians to update their own profile
    if (actor.role === "TECHNICIAN" && actor.id !== id) {
      throw new AppError("You can only update your own profile", 403);
    }

    const tech = await this.getById(id);

    // Check for email/phone conflicts (excluding self)
    if (dto.email || dto.phone) {
      const conflict = await technicianRepository.findByEmailOrPhone(
        dto.email ?? tech.email,
        dto.phone ?? tech.phone,
        id,
      );
      if (conflict) throw new AppError("Email or phone already in use", 409);
    }

    const updateData: Prisma.TechnicianUpdateInput = {
      ...(dto.fullName !== undefined && { fullName: dto.fullName }),
      ...(dto.phone !== undefined && { phone: dto.phone }),
      ...(dto.email !== undefined && { email: dto.email }),
      ...(dto.city !== undefined && { city: dto.city }),
      ...(dto.address !== undefined && { address: dto.address ?? null }),
      ...(dto.dob !== undefined && { dob: dto.dob ?? null }),
      ...(dto.panNumber !== undefined && { panNumber: dto.panNumber ?? null }),
      ...(dto.joinDate !== undefined && { joinDate: dto.joinDate }),
    };

    const updated = await technicianRepository.update(id, updateData);

    void AuditService.log({
      action: AuditAction.TECHNICIAN_UPDATED,
      entityType: "Technician",
      entityId: id,
      actorName: actor.name,
      actorType:
        actor.role === "TECHNICIAN" ? ActorType.TECHNICIAN : ActorType.USER,
      detail: { fields: Object.keys(dto), selfUpdate: actor.id === id },
      ipAddress: ip,
    }).catch(console.error);

    return updated;
  }

  async delete(id: string, actor: JWTPayload, ip?: string) {
    await this.getById(id, actor); // 404 / access guard

    const activeTickets = await technicianRepository.countActiveTickets(id);
    if (activeTickets > 0) {
      throw new AppError(
        `Cannot delete technician — ${activeTickets} active ticket(s) still assigned`,
        409,
      );
    }

    await technicianRepository.hardDelete(id);

    void AuditService.log({
      action: AuditAction.TECHNICIAN_DELETED,
      entityType: "Technician",
      entityId: id,
      actorName: actor.name,
      actorType: ActorType.USER,
      ipAddress: ip,
    }).catch(console.error);
  }
  async bulkCreate(
    dto: BulkCreateTechnicianDtoType,
    actor: JWTPayload,
    ip?: string,
  ) {
    const emails = dto.technicians.map((t) => t.email);
    const phones = dto.technicians.map((t) => t.phone);

    // 1. Check for duplicates within the payload itself
    const uniqueEmails = new Set(emails);
    const uniquePhones = new Set(phones);
    if (uniqueEmails.size !== emails.length) {
      throw new AppError(
        "Duplicate emails found within the upload payload",
        422,
      );
    }
    if (uniquePhones.size !== phones.length) {
      throw new AppError(
        "Duplicate phones found within the upload payload",
        422,
      );
    }

    // 2. Check for conflicts against existing DB records
    const conflicts = await technicianRepository.findAllByEmailsOrPhones(
      emails,
      phones,
    );
    if (conflicts.length > 0) {
      const conflictingEmails = conflicts
        .filter((c) => emails.includes(c.email))
        .map((c) => c.email);
      const conflictingPhones = conflicts
        .filter((c) => phones.includes(c.phone))
        .map((c) => c.phone);
      throw new AppError(
        `Conflicts with existing records — emails: [${conflictingEmails.join(", ")}], phones: [${conflictingPhones.join(", ")}]`,
        409,
      );
    }

    // 3. Hash all passwords + generate IDs inside a single transaction
    const records = await prisma.$transaction(async (tx) => {
      const counter = await tx.idCounter.upsert({
        where: { prefix: "TECH" },
        update: { lastValue: { increment: dto.technicians.length } },
        create: { prefix: "TECH", lastValue: dto.technicians.length },
        select: { lastValue: true },
      });

      // IDs are assigned in reverse so the first item in the array
      // gets the lowest sequential ID
      const lastValue = counter.lastValue;
      const firstValue = lastValue - dto.technicians.length + 1;

      return Promise.all(
        dto.technicians.map(async (t, i) => {
          const passwordHash = await BcryptService.hashPassword(t.password);
          const techId = `TECH-${String(firstValue + i).padStart(4, "0")}`;
          return {
            techId,
            fullName: t.fullName,
            phone: t.phone,
            email: t.email,
            city: t.city,
            panNumber: t.panNumber,
            address: t.address,
            passwordHash,
            joinDate: t.joinDate ?? new Date(),
            dob: t.dob,
          };
        }),
      );
    });

    const result = await technicianRepository.bulkCreate(records);

    // Assign branch memberships (payload branches or actor create-context branch)
    const created = await technicianRepository.findIdsByEmails(emails);
    const fallbackBranchId = await resolveCreateBranchId(actor, null);
    const byEmail = new Map(dto.technicians.map((t) => [t.email, t]));
    for (const row of created) {
      const src = byEmail.get(row.email);
      let branchIds = src?.branchIds?.length ? [...src.branchIds] : null;
      if (!branchIds) {
        branchIds = [fallbackBranchId];
      } else {
        for (const bid of branchIds) {
          await resolveCreateBranchId(actor, bid);
        }
      }
      const primary =
        src?.primaryBranchId && branchIds.includes(src.primaryBranchId)
          ? src.primaryBranchId
          : branchIds[0];
      await ensureTechnicianPrimaryBranch(row.id, branchIds, primary);
    }

    void AuditService.log({
      action: AuditAction.TECHNICIAN_CREATED,
      entityType: "Technician",
      entityId: "BULK",
      actorName: actor.name,
      actorType: ActorType.USER,
      detail: {
        count: result.count,
        emails,
      },
      ipAddress: ip,
    }).catch(console.error);

    return { created: result.count };
  }
  async bulkSendCredentials(
    dto: BulkSendCredentialsDtoType,
    actor: JWTPayload,
    ip?: string,
  ) {
    // Verify all technician IDs exist
    const technicians = await Promise.all(
      dto.entries.map(async ({ technicianId, password }) => {
        const tech = await technicianRepository.findById(technicianId);
        if (!tech)
          throw new AppError(`Technician ${technicianId} not found`, 404);
        return { tech, password };
      }),
    );

    // Fire emails — collect failures instead of throwing so one bad address
    // doesn't abort the whole batch
    const results = await Promise.allSettled(
      technicians.map(({ tech, password }) =>
        MailService.sendTechnicianCredentials(tech.email, {
          technicianName: tech.fullName,
          email: tech.email,
          password,
          loginUrl: "https://crm.raccainfotech.com/",
        }),
      ),
    );

    const failed: string[] = [];
    results.forEach((r, i) => {
      if (r.status === "rejected") {
        failed.push(technicians[i].tech.email);
        console.error(
          `Failed to send credentials to ${technicians[i].tech.email}:`,
          r.reason,
        );
      }
    });

    void AuditService.log({
      action: AuditAction.TECHNICIAN_UPDATED, // reuse closest action — no CREDENTIALS_SENT enum
      entityType: "Technician",
      entityId: "BULK_EMAIL",
      actorName: actor.name,
      actorType: ActorType.USER,
      detail: {
        sent: technicians.length - failed.length,
        failed,
      },
      ipAddress: ip,
    }).catch(console.error);

    return {
      sent: technicians.length - failed.length,
      failed,
    };
  }

  // ─── Export all technicians ──────────────────────────────────────────────────
  async exportAllTechnicians(
    filters: Omit<TechnicianListQueryDtoType, "page" | "limit"> | undefined,
    actor: JWTPayload,
  ): Promise<ITechnician[]> {
    const branchFilter = await resolveBranchFilter(actor, filters?.branchId);
    const { branchId: _ignored, ...rest } = filters ?? {};
    return technicianRepository
      .findAll(
        applyBranchFilter(
          {
            page: 1,
            limit: 999999,
            ...(rest.search !== undefined && { search: rest.search }),
            ...(rest.city !== undefined && { city: rest.city }),
            ...(rest.isActive !== undefined && { isActive: rest.isActive }),
            ...(rest.hasExitDate !== undefined && {
              hasExitDate: rest.hasExitDate,
            }),
            ...(rest.orgRoleId !== undefined && { orgRoleId: rest.orgRoleId }),
          },
          branchFilter,
        ),
      )
      .then((result) => result.data);
  }
}

export default new TechnicianService();
