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
} from "./interface.mts";
import type {
  CreateWarrantyDtoType,
  UpdateWarrantyDtoType,
  WarrantyListQueryDtoType,
} from "./dto.mts";
import type { JWTPayload } from "@/lib/jwt.mts";
import {
  assertActorCanAccessCustomer,
  assertUserCanAccessBranch,
  resolveHomeBranchFilter,
} from "@/lib/branch-scope.mts";
import inventoryService from "../inventory/service.mts";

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

  private async ensureAccessible(
    id: string,
    actor: JWTPayload,
  ): Promise<IWarranty> {
    const w = await this.ensureExists(id);
    const homeBranchId = w.customer?.homeBranchId;
    if (!homeBranchId) {
      throw new AppError("Warranty customer has no home branch", 403);
    }
    await assertUserCanAccessBranch(actor, homeBranchId);
    return w;
  }

  async getAll(
    q: WarrantyListQueryDtoType,
    actor: JWTPayload,
  ): Promise<PaginatedWarranties> {
    const { branchId, ...rest } = q;
    const homeBranchFilter = await resolveHomeBranchFilter(actor, branchId);
    return warrantyRepository.findAll({
      ...rest,
      ...(Object.keys(homeBranchFilter).length > 0
        ? { homeBranchFilter }
        : {}),
    });
  }

  async getById(id: string, actor: JWTPayload): Promise<IWarranty> {
    return this.ensureAccessible(id, actor);
  }

  async lookup(
    serialNumber: string,
    customerId: string,
    actor?: JWTPayload,
  ): Promise<WarrantyLookupResult | null> {
    if (actor) {
      await assertActorCanAccessCustomer(actor, customerId);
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
    await assertActorCanAccessCustomer(actor, dto.customerId);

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

    let productCategoryId = dto.productCategoryId;
    let productId: string | null = dto.productId ?? null;
    if (dto.productId) {
      const product = await inventoryService.ensureActiveProduct(dto.productId);
      productId = product.id;
      if (product.productCategoryId) {
        productCategoryId = product.productCategoryId;
      }
    }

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
          productCategoryId,
          productId,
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
    const existing = await this.ensureAccessible(id, actor);

    const startDate = dto.startDate ?? existing.startDate;
    const years = dto.periodYears ?? existing.periodYears;
    const months = dto.periodMonths ?? existing.periodMonths;
    const expiresAt = computeExpiresAt(startDate, years, months);

    let productId = existing.productId;
    let productCategoryId = existing.productCategoryId;
    if (dto.productId !== undefined) {
      if (dto.productId) {
        const product = await inventoryService.ensureActiveProduct(dto.productId);
        productId = product.id;
        if (product.productCategoryId) {
          productCategoryId = product.productCategoryId;
        }
      } else {
        productId = null;
      }
    }
    if (dto.productCategoryId) {
      productCategoryId = dto.productCategoryId;
    }

    // Delete old invoice if a new one is uploaded
    if (dto.invoiceUrl && existing.invoiceUrl) {
      deleteWarrantyInvoiceFile(existing.invoiceUrl);
    }

    const updated = await warrantyRepository.update(id, {
      description: dto.description,
      startDate: dto.startDate,
      periodYears: dto.periodYears,
      periodMonths: dto.periodMonths,
      status: dto.status,
      expiresAt,
      productId,
      productCategoryId,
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
    const existing = await this.ensureAccessible(id, actor);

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
    const warranty = await this.ensureAccessible(id, actor);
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
    const { branchId, ...rest } = filters ?? {};
    const homeBranchFilter = await resolveHomeBranchFilter(actor, branchId);
    return warrantyRepository
      .findAll({
        page: 1,
        limit: 999999,
        ...rest,
        ...(Object.keys(homeBranchFilter).length > 0
          ? { homeBranchFilter }
          : {}),
      })
      .then((result) => result.data);
  }
}

export default new WarrantyService();
