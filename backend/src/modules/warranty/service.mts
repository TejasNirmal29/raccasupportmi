import {
  AuditAction,
  ActorType,
  WarrantyLinkStatus,
  WarrantyStatus,
} from "@prisma/client.ts";
import { prisma } from "@/lib/prisma.mts";
import { AppError } from "@/middlewares/error.middleware.mts";
import AuditService from "@/utils/audit.service.mts";
import { deleteWarrantyInvoiceFile } from "@/middlewares/upload.mts";
import warrantyRepository, { warrantySelect } from "./repository.mts";
import type {
  IWarranty,
  PaginatedWarranties,
  WarrantyLookupResult,
  WarrantyFilters,
} from "./interface.mts";
import type {
  CreateWarrantyDtoType,
  UpdateWarrantyDtoType,
  WarrantyListQueryDtoType,
} from "./dto.mts";
import type { JWTPayload } from "@/lib/jwt.mts";
import {
  assertUserCanAccessBranch,
  canViewAllBranches,
  resolveHomeBranchFilter,
} from "@/lib/branch-scope.mts";

function computeExpiresAt(start: Date, years: number, months: number): Date {
  const d = new Date(start);
  d.setFullYear(d.getFullYear() + years);
  d.setMonth(d.getMonth() + months);
  return d;
}

class WarrantyService {
  private async ensureExists(id: string): Promise<IWarranty> {
    const w = await warrantyRepository.findById(id);
    if (!w) throw new AppError("Warranty not found", 404);
    return w;
  }

  private async assertCanAccessWarranty(
    warranty: IWarranty,
    actor: JWTPayload,
  ): Promise<void> {
    if (await canViewAllBranches(actor)) return;
    const homeBranchId = warranty.customer?.homeBranchId;
    if (!homeBranchId) {
      throw new AppError("Warranty not found", 404);
    }
    await assertUserCanAccessBranch(actor, homeBranchId);
  }

  private async assertCanAccessCustomerId(
    customerId: string,
    actor: JWTPayload,
  ): Promise<void> {
    if (await canViewAllBranches(actor)) return;
    const customer = await prisma.customer.findUnique({
      where: { id: customerId },
      select: { homeBranchId: true },
    });
    if (!customer) throw new AppError("Customer not found", 404);
    if (!customer.homeBranchId) {
      throw new AppError("You do not have access to this customer", 403);
    }
    await assertUserCanAccessBranch(actor, customer.homeBranchId);
  }

  async getAll(
    q: WarrantyListQueryDtoType,
    actor: JWTPayload,
  ): Promise<PaginatedWarranties> {
    const homeBranchFilter = await resolveHomeBranchFilter(actor, q.branchId);
    const { branchId: _ignored, ...rest } = q;
    return warrantyRepository.findAll({
      ...rest,
      homeBranchFilter,
    });
  }

  async getById(id: string, actor: JWTPayload): Promise<IWarranty> {
    const w = await this.ensureExists(id);
    await this.assertCanAccessWarranty(w, actor);
    return w;
  }

  async lookup(
    serialNumber: string,
    customerId: string,
    actor?: JWTPayload,
  ): Promise<WarrantyLookupResult | null> {
    if (actor) {
      await this.assertCanAccessCustomerId(customerId, actor);
    }
    return warrantyRepository.lookupBySerial(serialNumber, customerId);
  }

  // Used by ticket service — returns warrantyId + linkStatus to store on the ticket
  async resolveLink(
    serialNumber: string | undefined,
    customerId: string,
  ): Promise<{ warrantyId: string | null; linkStatus: WarrantyLinkStatus }> {
    if (!serialNumber)
      return { warrantyId: null, linkStatus: WarrantyLinkStatus.NOT_LINKED };

    const result = await warrantyRepository.lookupBySerial(
      serialNumber,
      customerId,
    );

    if (!result)
      return { warrantyId: null, linkStatus: WarrantyLinkStatus.NOT_LINKED };

    // VOID warranties should not be linked at all
    if (result.status === WarrantyStatus.VOID)
      return { warrantyId: null, linkStatus: WarrantyLinkStatus.NOT_LINKED };

    // Trust the status field set by cron; use date only as a safety net for
    // same-day cases where cron hasn't run yet (compare dates, not datetimes)
    const todayUTC = new Date();
    todayUTC.setUTCHours(0, 0, 0, 0);
    const expiresAtUTC = new Date(result.expiresAt);
    expiresAtUTC.setUTCHours(0, 0, 0, 0);

    const isActive =
      result.status === WarrantyStatus.ACTIVE && expiresAtUTC >= todayUTC;

    return {
      warrantyId: result.warrantyId,
      linkStatus: isActive
        ? WarrantyLinkStatus.LINKED_IN_WARRANTY
        : WarrantyLinkStatus.LINKED_EXPIRED,
    };
  }

  async create(
    dto: CreateWarrantyDtoType,
    actor: JWTPayload,
    actorType: ActorType,
    ip?: string,
  ): Promise<IWarranty> {
    await this.assertCanAccessCustomerId(dto.customerId, actor);

    if (
      await warrantyRepository.existsBySerialAndCustomer(
        dto.serialNumber,
        dto.customerId,
      )
    ) {
      throw new AppError(
        "Warranty for this serial number already exists for this customer",
        409,
      );
    }

    const expiresAt = computeExpiresAt(
      dto.startDate,
      dto.periodYears,
      dto.periodMonths,
    );

    const warranty = await prisma.$transaction(async (tx) => {
      const c = await tx.idCounter.upsert({
        where: { prefix: "WTY" },
        update: { lastValue: { increment: 1 } },
        create: { prefix: "WTY", lastValue: 1 },
        select: { lastValue: true },
      });
      const warrantyNo = `WTY-${String(c.lastValue).padStart(5, "0")}`;

      return tx.warranty.create({
        data: {
          warrantyNo,
          customerId: dto.customerId,
          productCategoryId: dto.productCategoryId,
          serialNumber: dto.serialNumber,
          description: dto.description,
          startDate: dto.startDate,
          periodYears: dto.periodYears,
          periodMonths: dto.periodMonths,
          expiresAt,
          invoiceUrl: dto.invoiceUrl ?? null,
          createdByUserId: actorType === ActorType.USER ? actor.id : undefined,
          createdByTechId:
            actorType === ActorType.TECHNICIAN ? actor.id : undefined,
          createdByActorName: actor.name,
          createdByActorType: actorType,
        },
        select: warrantySelect,
      });
    });

    void AuditService.log({
      action: AuditAction.WARRANTY_CREATED,
      entityType: "Warranty",
      entityId: warranty.id,
      actorName: actor.name,
      actorType,
      performedByUserId: actorType === ActorType.USER ? actor.id : undefined,
      performedByTechId:
        actorType === ActorType.TECHNICIAN ? actor.id : undefined,
      detail: {
        serialNumber: dto.serialNumber,
        warrantyNo: warranty.warrantyNo,
      },
      ipAddress: ip,
    }).catch(console.error);

    return warranty as IWarranty;
  }

  async update(
    id: string,
    dto: UpdateWarrantyDtoType,
    actor: JWTPayload,
    actorType: ActorType,
    ip?: string,
  ): Promise<IWarranty> {
    const existing = await this.ensureExists(id);
    await this.assertCanAccessWarranty(existing, actor);

    const startDate = dto.startDate ?? existing.startDate;
    const years = dto.periodYears ?? existing.periodYears;
    const months = dto.periodMonths ?? existing.periodMonths;
    const expiresAt = computeExpiresAt(startDate, years, months);

    // Delete old invoice if a new one is uploaded
    if (dto.invoiceUrl && existing.invoiceUrl) {
      deleteWarrantyInvoiceFile(existing.invoiceUrl);
    }

    const updated = await warrantyRepository.update(id, {
      ...dto,
      expiresAt,
      ...(dto.invoiceUrl !== undefined && { invoiceUrl: dto.invoiceUrl }),
    });

    void AuditService.log({
      action: AuditAction.WARRANTY_UPDATED,
      entityType: "Warranty",
      entityId: id,
      actorName: actor.name,
      actorType,
      performedByUserId: actorType === ActorType.USER ? actor.id : undefined,
      performedByTechId:
        actorType === ActorType.TECHNICIAN ? actor.id : undefined,
      detail: { changes: dto },
      ipAddress: ip,
    }).catch(console.error);

    return updated;
  }

  async delete(
    id: string,
    actor: JWTPayload,
    actorType: ActorType,
    ip?: string,
  ): Promise<void> {
    const existing = await this.ensureExists(id);
    await this.assertCanAccessWarranty(existing, actor);

    const linked = await warrantyRepository.countLinkedTickets(id);
    if (linked > 0)
      throw new AppError(
        `Cannot delete — ${linked} ticket(s) linked to this warranty`,
        400,
      );

    if (existing.invoiceUrl) deleteWarrantyInvoiceFile(existing.invoiceUrl);

    await warrantyRepository.hardDelete(id);

    void AuditService.log({
      action: AuditAction.WARRANTY_DELETED,
      entityType: "Warranty",
      entityId: id,
      actorName: actor.name,
      actorType,
      performedByUserId: actorType === ActorType.USER ? actor.id : undefined,
      performedByTechId:
        actorType === ActorType.TECHNICIAN ? actor.id : undefined,
      detail: {
        warrantyNo: existing.warrantyNo,
        serialNumber: existing.serialNumber,
      },
      ipAddress: ip,
    }).catch(console.error);
  }

  async getWarrantyDetail(
    id: string,
    ticketPage: number,
    ticketLimit: number,
    actor: JWTPayload,
  ): Promise<{ warranty: IWarranty; tickets: any }> {
    const warranty = await this.ensureExists(id);
    await this.assertCanAccessWarranty(warranty, actor);
    const tickets = await warrantyRepository.findLinkedTickets(
      id,
      ticketPage,
      ticketLimit,
    );
    return { warranty, tickets };
  }

  // ─── Export all warranties ───────────────────────────────────────────────────
  async exportAllWarranties(
    filters: Omit<WarrantyListQueryDtoType, "page" | "limit"> | undefined,
    actor: JWTPayload,
  ): Promise<IWarranty[]> {
    const homeBranchFilter = await resolveHomeBranchFilter(
      actor,
      filters?.branchId,
    );
    const { branchId: _ignored, ...rest } = filters ?? {};
    return warrantyRepository
      .findAll({
        page: 1,
        limit: 999999,
        ...rest,
        homeBranchFilter,
      })
      .then((result) => result.data);
  }
}

export default new WarrantyService();
