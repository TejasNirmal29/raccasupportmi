// src/modules/departments/service.mts

import { ActorType, AuditAction } from "@prisma/client.ts";
import { AppError } from "@/middlewares/error.middleware.mts";
import AuditService from "@/utils/audit.service.mts";
import type { JWTPayload } from "@/lib/jwt.mts";
import departmentRepository from "./repository.mts";
import type {
  IDepartment,
  PaginatedDepartments,
} from "./interface.mts";
import type {
  CreateDepartmentDtoType,
  DepartmentListQueryDtoType,
  UpdateDepartmentDtoType,
} from "./dto.mts";

class DepartmentService {
  private async ensureExists(id: string): Promise<IDepartment> {
    const dept = await departmentRepository.findById(id);
    if (!dept) throw new AppError("Department not found", 404);
    return dept;
  }

  async list(query: DepartmentListQueryDtoType): Promise<PaginatedDepartments> {
    return departmentRepository.findAll(query);
  }

  async getOptions(): Promise<Pick<IDepartment, "id" | "name" | "code">[]> {
    const rows = await departmentRepository.findAllActive();
    return rows.map(({ id, name, code }) => ({ id, name, code }));
  }

  async getById(id: string): Promise<IDepartment> {
    return this.ensureExists(id);
  }

  async create(
    dto: CreateDepartmentDtoType,
    actor: JWTPayload,
  ): Promise<IDepartment> {
    const conflict = await departmentRepository.findByCode(dto.code);
    if (conflict) throw new AppError("Department code already in use", 409);

    const dept = await departmentRepository.create({
      name: dto.name,
      code: dto.code,
    });

    void AuditService.log({
      action: AuditAction.DEPARTMENT_CREATED,
      entityType: "Department",
      entityId: dept.id,
      actorName: actor.name,
      actorType: ActorType.USER,
      performedByUserId: actor.id,
      detail: { name: dept.name, code: dept.code },
    }).catch((err) => console.error("[audit] DEPARTMENT_CREATED failed:", err));

    return dept;
  }

  async update(
    id: string,
    dto: UpdateDepartmentDtoType,
    actor: JWTPayload,
  ): Promise<IDepartment> {
    await this.ensureExists(id);

    if (dto.code) {
      const conflict = await departmentRepository.findByCode(dto.code, id);
      if (conflict) throw new AppError("Department code already in use", 409);
    }

    const dept = await departmentRepository.update(id, {
      ...(dto.name !== undefined && { name: dto.name }),
      ...(dto.code !== undefined && { code: dto.code }),
      ...(dto.isActive !== undefined && { isActive: dto.isActive }),
    });

    void AuditService.log({
      action: AuditAction.DEPARTMENT_UPDATED,
      entityType: "Department",
      entityId: id,
      actorName: actor.name,
      actorType: ActorType.USER,
      performedByUserId: actor.id,
      detail: { changes: dto },
    }).catch((err) => console.error("[audit] DEPARTMENT_UPDATED failed:", err));

    return dept;
  }

  async deactivate(id: string, actor: JWTPayload): Promise<IDepartment> {
    const existing = await this.ensureExists(id);
    if (!existing.isActive) {
      throw new AppError("Department is already inactive", 400);
    }

    const dept = await departmentRepository.deactivate(id);

    void AuditService.log({
      action: AuditAction.DEPARTMENT_DELETED,
      entityType: "Department",
      entityId: id,
      actorName: actor.name,
      actorType: ActorType.USER,
      performedByUserId: actor.id,
      detail: { name: dept.name, code: dept.code, softDelete: true },
    }).catch((err) => console.error("[audit] DEPARTMENT_DELETED failed:", err));

    return dept;
  }
}

export default new DepartmentService();
