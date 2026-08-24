// src/modules/leave/service.mts

import {
  ActorType,
  AuditAction,
  LeaveStatus,
} from "@prisma/client.ts";
import { prisma } from "@/lib/prisma.mts";
import { AppError } from "@/middlewares/error.middleware.mts";
import type { JWTPayload } from "@/lib/jwt.mts";
import {
  assertUserCanAccessBranch,
  getUserPrimaryBranchId,
  getTechnicianPrimaryBranchId,
  resolveBranchFilter,
} from "@/lib/branch-scope.mts";
import AuditService from "@/utils/audit.service.mts";
import leaveRepository, {
  leaveInclude,
  mapLeaveRequest,
} from "./repository.mts";
import type { ILeaveRequest, PaginatedLeaveRequests } from "./interface.mts";
import type {
  CreateLeaveRequestDtoType,
  LeaveListQueryDtoType,
  ReviewLeaveDtoType,
} from "./dto.mts";

function calcDays(start: Date, end: Date): number {
  const ms = end.getTime() - start.getTime();
  return Math.max(1, Math.floor(ms / (1000 * 60 * 60 * 24)) + 1);
}

class LeaveService {
  private async ensureExists(
    id: string,
    actor?: JWTPayload,
  ): Promise<ILeaveRequest> {
    const row = await leaveRepository.findById(id);
    if (!row) throw new AppError("Leave request not found", 404);
    if (actor?.role === "TECHNICIAN") {
      if (row.technicianId !== actor.id) {
        throw new AppError("Forbidden: leave request is not yours", 403);
      }
      return row;
    }
    if (actor && row.branchId) {
      await assertUserCanAccessBranch(actor, row.branchId);
    }
    return row;
  }

  async list(
    query: LeaveListQueryDtoType,
    actor: JWTPayload,
  ): Promise<PaginatedLeaveRequests> {
    const listFilters = {
      page: query.page,
      limit: query.limit,
      status: query.status,
      leaveType: query.leaveType,
      dateFrom: query.dateFrom,
      dateTo: query.dateTo,
    };

    if (actor.role === "TECHNICIAN") {
      return leaveRepository.findAll({
        ...listFilters,
        technicianId: actor.id,
      });
    }

    const branchFilter = await resolveBranchFilter(actor, query.branchId);
    const branchId =
      "branchId" in branchFilter ? branchFilter.branchId : undefined;

    return leaveRepository.findAll({
      ...listFilters,
      userId: query.userId,
      technicianId: query.technicianId,
      branchId,
      search: query.search,
    });
  }

  async getById(id: string, actor: JWTPayload): Promise<ILeaveRequest> {
    return this.ensureExists(id, actor);
  }

  async create(
    dto: CreateLeaveRequestDtoType,
    actor: JWTPayload,
  ): Promise<ILeaveRequest> {
    let userId = dto.userId ?? (!dto.technicianId ? actor.id : undefined);
    let technicianId = dto.technicianId;

    if (actor.role === "TECHNICIAN") {
      userId = undefined;
      technicianId = actor.id;
    }

    if (!userId && !technicianId) {
      throw new AppError("Provide either userId or technicianId", 400);
    }
    if (userId && technicianId) {
      throw new AppError("Provide only one of userId or technicianId", 400);
    }

    if (userId) {
      const user = await prisma.user.findFirst({
        where: { id: userId, isActive: true },
        select: { id: true },
      });
      if (!user) throw new AppError("User not found", 404);
    }

    if (technicianId) {
      const tech = await prisma.technician.findFirst({
        where: { id: technicianId, isActive: true },
        select: { id: true },
      });
      if (!tech) throw new AppError("Technician not found", 404);
    }

    let branchId = dto.branchId ?? null;
    if (actor.role === "TECHNICIAN") {
      branchId = (await getTechnicianPrimaryBranchId(actor.id)) ?? branchId;
    } else if (branchId) {
      await assertUserCanAccessBranch(actor, branchId);
    } else if (userId) {
      branchId = await getUserPrimaryBranchId(userId);
    }

    const days = dto.days ?? calcDays(dto.startDate, dto.endDate);

    const row = await prisma.leaveRequest.create({
      data: {
        userId: userId ?? null,
        technicianId: technicianId ?? null,
        branchId,
        leaveType: dto.leaveType,
        status: LeaveStatus.PENDING,
        startDate: dto.startDate,
        endDate: dto.endDate,
        days,
        reason: dto.reason ?? null,
      },
      include: leaveInclude,
    });

    void AuditService.log({
      action: AuditAction.LEAVE_REQUESTED,
      entityType: "LeaveRequest",
      entityId: row.id,
      actorName: actor.name,
      actorType:
        actor.role === "TECHNICIAN" ? ActorType.TECHNICIAN : ActorType.USER,
      performedByUserId: actor.role === "SUPER_ADMIN" ? actor.id : undefined,
      performedByTechId: actor.role === "TECHNICIAN" ? actor.id : undefined,
      detail: {
        leaveType: row.leaveType,
        startDate: row.startDate,
        endDate: row.endDate,
        days,
      },
    }).catch((err) => console.error("[audit] LEAVE_REQUESTED failed:", err));

    return mapLeaveRequest(row);
  }

  async approve(
    id: string,
    dto: ReviewLeaveDtoType,
    actor: JWTPayload,
  ): Promise<ILeaveRequest> {
    const existing = await this.ensureExists(id, actor);
    if (existing.status !== LeaveStatus.PENDING) {
      throw new AppError("Only pending leave requests can be approved", 400);
    }

    const row = await prisma.leaveRequest.update({
      where: { id },
      data: {
        status: LeaveStatus.APPROVED,
        reviewNotes: dto.reviewNotes ?? null,
        approvedByUserId: actor.id,
        reviewedAt: new Date(),
      },
      include: leaveInclude,
    });

    void AuditService.log({
      action: AuditAction.LEAVE_APPROVED,
      entityType: "LeaveRequest",
      entityId: id,
      actorName: actor.name,
      actorType: ActorType.USER,
      performedByUserId: actor.id,
      detail: { reviewNotes: dto.reviewNotes ?? null },
    }).catch((err) => console.error("[audit] LEAVE_APPROVED failed:", err));

    return mapLeaveRequest(row);
  }

  async reject(
    id: string,
    dto: ReviewLeaveDtoType,
    actor: JWTPayload,
  ): Promise<ILeaveRequest> {
    const existing = await this.ensureExists(id, actor);
    if (existing.status !== LeaveStatus.PENDING) {
      throw new AppError("Only pending leave requests can be rejected", 400);
    }

    const row = await prisma.leaveRequest.update({
      where: { id },
      data: {
        status: LeaveStatus.REJECTED,
        reviewNotes: dto.reviewNotes ?? null,
        approvedByUserId: actor.id,
        reviewedAt: new Date(),
      },
      include: leaveInclude,
    });

    void AuditService.log({
      action: AuditAction.LEAVE_REJECTED,
      entityType: "LeaveRequest",
      entityId: id,
      actorName: actor.name,
      actorType: ActorType.USER,
      performedByUserId: actor.id,
      detail: { reviewNotes: dto.reviewNotes ?? null },
    }).catch((err) => console.error("[audit] LEAVE_REJECTED failed:", err));

    return mapLeaveRequest(row);
  }

  async cancel(id: string, actor: JWTPayload): Promise<ILeaveRequest> {
    const existing = await this.ensureExists(id, actor);
    if (actor.role === "TECHNICIAN" && existing.technicianId !== actor.id) {
      throw new AppError("Forbidden: leave request is not yours", 403);
    }
    if (
      existing.status !== LeaveStatus.PENDING &&
      existing.status !== LeaveStatus.APPROVED
    ) {
      throw new AppError(
        `Cannot cancel leave in ${existing.status.toLowerCase()} status`,
        400,
      );
    }

    const row = await prisma.leaveRequest.update({
      where: { id },
      data: {
        status: LeaveStatus.CANCELLED,
        reviewedAt: new Date(),
      },
      include: leaveInclude,
    });

    void AuditService.log({
      action: AuditAction.LEAVE_CANCELLED,
      entityType: "LeaveRequest",
      entityId: id,
      actorName: actor.name,
      actorType:
        actor.role === "TECHNICIAN" ? ActorType.TECHNICIAN : ActorType.USER,
      performedByUserId: actor.role === "SUPER_ADMIN" ? actor.id : undefined,
      performedByTechId: actor.role === "TECHNICIAN" ? actor.id : undefined,
      detail: { previousStatus: existing.status },
    }).catch((err) => console.error("[audit] LEAVE_CANCELLED failed:", err));

    return mapLeaveRequest(row);
  }
}

export default new LeaveService();
