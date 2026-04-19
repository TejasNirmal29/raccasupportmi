import { prisma } from "@/lib/prisma.mts";
import BcryptService from "@/lib/brcypt.mts";
import { AppError } from "@/middlewares/error.middleware.mts";
import AuditService from "@/utils/audit.service.mts";
import { AuditAction } from "@prisma/client.ts";
import technicianRepository from "./repository.mts";
import type {
  CreateTechnicianDtoType,
  UpdateTechnicianDtoType,
  TechnicianListQueryDtoType,
} from "./dto.mts";
import type { JWTPayload } from "@/lib/jwt.mts";

class TechnicianService {
  async getOptions() {
    return technicianRepository.getOptions();
  }
  async getAll(query: TechnicianListQueryDtoType) {
    return technicianRepository.findAll(query);
  }

  async getById(id: string) {
    const tech = await technicianRepository.findById(id);
    if (!tech) throw new AppError("Technician not found", 404);
    return tech;
  }

  async create(dto: CreateTechnicianDtoType, actor: JWTPayload, ip?: string) {
    const exists = await technicianRepository.findByEmailOrPhone(
      dto.email,
      dto.phone,
    );
    if (exists) throw new AppError("Email or phone already in use", 409);

    // Generate techId inside a transaction to prevent race conditions
    const techId = await prisma.$transaction(async (tx) => {
      const counter = await tx.idCounter.upsert({
        where: { prefix: "TECH" },
        update: { lastValue: { increment: 1 } },
        create: { prefix: "TECH", lastValue: 1 },
        select: { lastValue: true },
      });
      return `TECH-${String(counter.lastValue).padStart(4, "0")}`;
    });

    const passwordHash = await BcryptService.hashPassword(dto.password);

    const tech = await technicianRepository.create({
      techId,
      fullName: dto.fullName,
      phone: dto.phone,
      email: dto.email,
      city: dto.city,
      panNumber: dto.panNumber,
      address: dto.address,
      passwordHash,
    });

    void AuditService.log({
      action: AuditAction.TECHNICIAN_CREATED,
      entityType: "Technician",
      entityId: tech.id,
      performedById: actor.id,
      detail: { techId: tech.techId, email: tech.email },
      ipAddress: ip,
    }).catch(console.error);

    return tech;
  }

  async update(
    id: string,
    dto: UpdateTechnicianDtoType,
    actor: JWTPayload,
    ip?: string,
  ) {
    await this.getById(id); 

    if (dto.email || dto.phone) {
      const conflict = await technicianRepository.findByEmailOrPhone(
        dto.email ?? "",
        dto.phone ?? "",
        id,
      );
      if (conflict) throw new AppError("Email or phone already in use", 409);
    }

    const updateData: Record<string, unknown> = {
      ...(dto.fullName && { fullName: dto.fullName }),
      ...(dto.phone && { phone: dto.phone }),
      ...(dto.email && { email: dto.email }),
      ...(dto.city && { city: dto.city }),
      ...(dto.panNumber !== undefined && { panNumber: dto.panNumber }),
      ...(dto.address !== undefined && { address: dto.address }),
    };

    if (dto.password) {
      updateData.passwordHash = await BcryptService.hashPassword(dto.password);
      // Rotate tokenVersion on password change to invalidate existing sessions
      updateData.tokenVersion = { increment: 1 };
    }

    const updated = await technicianRepository.update(id, updateData);

    void AuditService.log({
      action: AuditAction.TECHNICIAN_UPDATED,
      entityType: "Technician",
      entityId: id,
      performedById: actor.id,
      detail: { fields: Object.keys(dto) },
      ipAddress: ip,
    }).catch(console.error);

    return updated;
  }

  async delete(id: string, actor: JWTPayload, ip?: string) {
    await this.getById(id); // 404 guard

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
      performedById: actor.id,
      ipAddress: ip,
    }).catch(console.error);
  }
}

export default new TechnicianService();
