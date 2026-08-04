import { prisma } from "@/lib/prisma.mts";
import BcryptService from "@/lib/brcypt.mts";
import { AppError } from "@/middlewares/error.middleware.mts";
import AuditService from "@/utils/audit.service.mts";
import { AuditAction, ActorType } from "@prisma/client.ts";
import technicianRepository from "./repository.mts";
import type {
  CreateTechnicianDtoType,
  UpdateTechnicianDtoType,
  UpdateTechnicianProfileDtoType,
  TechnicianListQueryDtoType,
  BulkCreateTechnicianDtoType,
  BulkSendCredentialsDtoType,
} from "./dto.mts";
import type { JWTPayload } from "@/lib/jwt.mts";
import type { ITechnician, TechnicianFilters } from "./interface.mts";
import { Prisma } from "@prisma/client.ts";
import MailService from "@/utils/mailer.mts";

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
        },
      });
    });

    void AuditService.log({
      action: AuditAction.TECHNICIAN_CREATED,
      entityType: "Technician",
      entityId: tech.id,
      actorName: actor.name,
      actorType: ActorType.USER,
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
    };

    if (dto.password) {
      updateData.passwordHash = await BcryptService.hashPassword(dto.password);
      // Rotate tokenVersion on password change to invalidate existing sessions
      updateData.tokenVersion = { increment: 1 };
    }

    const privilegeChanged =
      dto.quotationCanCreate !== undefined ||
      dto.quotationCanEdit !== undefined ||
      dto.quotationCanExport !== undefined;
    if (privilegeChanged) {
      updateData.tokenVersion = { increment: 1 };
    }

    const updated = await technicianRepository.update(id, updateData);

    void AuditService.log({
      action: AuditAction.TECHNICIAN_UPDATED,
      entityType: "Technician",
      entityId: id,
      actorName: actor.name,
      actorType: ActorType.USER,
      detail: { fields: Object.keys(dto) },
      ipAddress: ip,
    }).catch(console.error);

    return updated;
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
    filters?: Omit<TechnicianFilters, "page" | "limit">,
  ): Promise<ITechnician[]> {
    const { search, city, isActive } = filters ?? {};
    return technicianRepository
      .findAll({
        page: 1,
        limit: 999999,
        ...(search !== undefined && { search }),
        ...(city !== undefined && { city }),
        ...(isActive !== undefined && { isActive }),
      })
      .then((result) => result.data);
  }
}

export default new TechnicianService();
