// src/modules/branches/service.mts

import { AuditAction, ActorType } from "@prisma/client.ts";
import { AppError } from "@/middlewares/error.middleware.mts";
import AuditService from "@/utils/audit.service.mts";
import type { JWTPayload } from "@/lib/jwt.mts";
import {
  assertBranchExists,
  canViewAllBranches,
  ensureTechnicianPrimaryBranch,
  ensureUserPrimaryBranch,
  getDefaultBranchId,
  getTechnicianBranchIds,
  getTechnicianPrimaryBranchId,
  getUserBranchIds,
  getUserPrimaryBranchId,
} from "@/lib/branch-scope.mts";
import branchRepository from "./repository.mts";
import type {
  IBranch,
  MeBranchesResult,
  PaginatedBranches,
  TechnicianBranchMemberships,
  UserBranchMemberships,
} from "./interface.mts";
import type {
  BranchListQueryDtoType,
  CreateBranchDtoType,
  UpdateBranchDtoType,
  UpdateTechnicianBranchesDtoType,
  UpdateUserBranchesDtoType,
} from "./dto.mts";

class BranchService {
  private async ensureExists(id: string): Promise<IBranch> {
    const branch = await branchRepository.findById(id);
    if (!branch) throw new AppError("Branch not found", 404);
    return branch;
  }

  private async safeDefaultBranchId(): Promise<string | null> {
    try {
      return await getDefaultBranchId();
    } catch {
      return null;
    }
  }

  async getPublicOptions(): Promise<Pick<IBranch, "id" | "name" | "code">[]> {
    const branches = await branchRepository.findAllActive();
    return branches.map(({ id, name, code }) => ({ id, name, code }));
  }

  async getMe(actor: JWTPayload): Promise<MeBranchesResult> {
    const canViewAll = await canViewAllBranches(actor);
    const isTechnician = actor.role === "TECHNICIAN";

    const [primaryBranchId, defaultBranchId, membershipBranchIds] =
      await Promise.all([
        isTechnician
          ? getTechnicianPrimaryBranchId(actor.id)
          : getUserPrimaryBranchId(actor.id),
        this.safeDefaultBranchId(),
        isTechnician
          ? getTechnicianBranchIds(actor.id)
          : getUserBranchIds(actor.id),
      ]);

    const branches = canViewAll
      ? await branchRepository.findAllActive()
      : await branchRepository.findManyByIds(membershipBranchIds);

    return {
      branches,
      primaryBranchId,
      defaultBranchId,
      canViewAll,
      membershipBranchIds,
    };
  }

  async list(
    query: BranchListQueryDtoType,
    _actor: JWTPayload,
  ): Promise<PaginatedBranches> {
    // Access gated by requireModulePermission(BRANCHES, view) on the router.
    return branchRepository.findAll(query);
  }

  async getOptions(
    actor: JWTPayload,
  ): Promise<Pick<IBranch, "id" | "name" | "code">[]> {
    const canViewAll = await canViewAllBranches(actor);
    const isTechnician = actor.role === "TECHNICIAN";
    const branches = canViewAll
      ? await branchRepository.findAllActive()
      : await branchRepository.findManyByIds(
          isTechnician
            ? await getTechnicianBranchIds(actor.id)
            : await getUserBranchIds(actor.id),
        );
    return branches.map(({ id, name, code }) => ({ id, name, code }));
  }

  async getById(id: string, _actor: JWTPayload): Promise<IBranch> {
    // Access gated by requireModulePermission(BRANCHES, view) on the router.
    return this.ensureExists(id);
  }

  async create(dto: CreateBranchDtoType, actor: JWTPayload): Promise<IBranch> {
    if (!actor.isSystemAdmin) {
      throw new AppError("Only system administrators can manage branches", 403);
    }
    const conflict = await branchRepository.findByCode(dto.code);
    if (conflict) throw new AppError("Branch code already in use", 409);

    const branch = await branchRepository.create({
      name: dto.name,
      code: dto.code,
      city: dto.city ?? null,
      state: dto.state ?? null,
      pincode: dto.pincode ?? null,
      gstin: dto.gstin ?? null,
      address: dto.address ?? null,
      phone: dto.phone ?? null,
      isDefault: dto.isDefault ?? false,
    });

    void AuditService.log({
      action: AuditAction.BRANCH_CREATED,
      entityType: "Branch",
      entityId: branch.id,
      actorName: actor.name,
      actorType: ActorType.USER,
      performedByUserId: actor.id,
      detail: { name: branch.name, code: branch.code },
    }).catch((err) => console.error("[audit] BRANCH_CREATED failed:", err));

    return branch;
  }

  private async assertDeactivatable(id: string, existing: IBranch): Promise<void> {
    if (existing.isDefault) {
      throw new AppError(
        "Cannot deactivate the default branch. Set another branch as default first.",
        400,
      );
    }
    const activeCount = await branchRepository.countActive(id);
    if (existing.isActive && activeCount < 1) {
      throw new AppError("Cannot deactivate the last active branch", 400);
    }
  }

  async update(
    id: string,
    dto: UpdateBranchDtoType,
    actor: JWTPayload,
  ): Promise<IBranch> {
    if (!actor.isSystemAdmin) {
      throw new AppError("Only system administrators can manage branches", 403);
    }
    const existing = await this.ensureExists(id);

    if (dto.code) {
      const conflict = await branchRepository.findByCode(dto.code, id);
      if (conflict) throw new AppError("Branch code already in use", 409);
    }

    if (dto.isActive === false && existing.isActive) {
      await this.assertDeactivatable(id, existing);
    }

    const branch = await branchRepository.update(id, {
      ...(dto.name !== undefined && { name: dto.name }),
      ...(dto.code !== undefined && { code: dto.code }),
      ...(dto.city !== undefined && { city: dto.city }),
      ...(dto.state !== undefined && { state: dto.state }),
      ...(dto.pincode !== undefined && { pincode: dto.pincode }),
      ...(dto.gstin !== undefined && { gstin: dto.gstin }),
      ...(dto.address !== undefined && { address: dto.address }),
      ...(dto.phone !== undefined && { phone: dto.phone }),
      ...(dto.isDefault !== undefined && { isDefault: dto.isDefault }),
      ...(dto.isActive !== undefined && { isActive: dto.isActive }),
    });

    void AuditService.log({
      action: AuditAction.BRANCH_UPDATED,
      entityType: "Branch",
      entityId: id,
      actorName: actor.name,
      actorType: ActorType.USER,
      performedByUserId: actor.id,
      detail: { changes: dto },
    }).catch((err) => console.error("[audit] BRANCH_UPDATED failed:", err));

    return branch;
  }

  async setDefault(id: string, actor: JWTPayload): Promise<IBranch> {
    if (!actor.isSystemAdmin) {
      throw new AppError("Only system administrators can manage branches", 403);
    }
    await assertBranchExists(id, { requireActive: true });
    const branch = await branchRepository.setDefault(id);

    void AuditService.log({
      action: AuditAction.BRANCH_UPDATED,
      entityType: "Branch",
      entityId: id,
      actorName: actor.name,
      actorType: ActorType.USER,
      performedByUserId: actor.id,
      detail: { action: "set-default", code: branch.code },
    }).catch((err) => console.error("[audit] BRANCH_UPDATED failed:", err));

    return branch;
  }

  async deactivate(id: string, actor: JWTPayload): Promise<IBranch> {
    if (!actor.isSystemAdmin) {
      throw new AppError("Only system administrators can manage branches", 403);
    }
    const existing = await this.ensureExists(id);
    if (!existing.isActive) {
      throw new AppError("Branch is already inactive", 400);
    }
    await this.assertDeactivatable(id, existing);

    const branch = await branchRepository.deactivate(id);

    void AuditService.log({
      action: AuditAction.BRANCH_DELETED,
      entityType: "Branch",
      entityId: id,
      actorName: actor.name,
      actorType: ActorType.USER,
      performedByUserId: actor.id,
      detail: { name: branch.name, code: branch.code, softDelete: true },
    }).catch((err) => console.error("[audit] BRANCH_DELETED failed:", err));

    return branch;
  }

  // ── User membership ──────────────────────────────────────────────────────

  async getUserMemberships(userId: string): Promise<UserBranchMemberships> {
    const user = await branchRepository.findUser(userId);
    if (!user) throw new AppError("User not found", 404);

    const rows = await branchRepository.findUserBranches(userId);
    const primary = rows.find((r) => r.isPrimary);

    return {
      user,
      branches: rows.map((r) => ({
        branchId: r.branchId,
        branch: r.branch,
        isPrimary: r.isPrimary,
      })),
      primaryBranchId: primary?.branchId ?? null,
    };
  }

  async updateUserMemberships(
    userId: string,
    dto: UpdateUserBranchesDtoType,
    actor: JWTPayload,
  ): Promise<UserBranchMemberships> {
    const user = await branchRepository.findUser(userId);
    if (!user) throw new AppError("User not found", 404);

    await ensureUserPrimaryBranch(userId, dto.branchIds, dto.primaryBranchId);

    void AuditService.log({
      action: AuditAction.BRANCH_UPDATED,
      entityType: "User",
      entityId: userId,
      actorName: actor.name,
      actorType: ActorType.USER,
      performedByUserId: actor.id,
      detail: {
        action: "update-user-branches",
        branchIds: dto.branchIds,
        primaryBranchId: dto.primaryBranchId ?? null,
      },
    }).catch((err) => console.error("[audit] BRANCH_UPDATED failed:", err));

    return this.getUserMemberships(userId);
  }

  // ── Technician membership ────────────────────────────────────────────────

  async getTechnicianMemberships(
    technicianId: string,
  ): Promise<TechnicianBranchMemberships> {
    const technician = await branchRepository.findTechnician(technicianId);
    if (!technician) throw new AppError("Technician not found", 404);

    const rows = await branchRepository.findTechnicianBranches(technicianId);
    const primary = rows.find((r) => r.isPrimary);

    return {
      technician,
      branches: rows.map((r) => ({
        branchId: r.branchId,
        branch: r.branch,
        isPrimary: r.isPrimary,
      })),
      primaryBranchId: primary?.branchId ?? null,
    };
  }

  async updateTechnicianMemberships(
    technicianId: string,
    dto: UpdateTechnicianBranchesDtoType,
    actor: JWTPayload,
  ): Promise<TechnicianBranchMemberships> {
    const technician = await branchRepository.findTechnician(technicianId);
    if (!technician) throw new AppError("Technician not found", 404);

    await ensureTechnicianPrimaryBranch(
      technicianId,
      dto.branchIds,
      dto.primaryBranchId,
    );

    void AuditService.log({
      action: AuditAction.BRANCH_UPDATED,
      entityType: "Technician",
      entityId: technicianId,
      actorName: actor.name,
      actorType: ActorType.USER,
      performedByUserId: actor.id,
      detail: {
        action: "update-technician-branches",
        branchIds: dto.branchIds,
        primaryBranchId: dto.primaryBranchId ?? null,
      },
    }).catch((err) => console.error("[audit] BRANCH_UPDATED failed:", err));

    return this.getTechnicianMemberships(technicianId);
  }
}

export default new BranchService();
