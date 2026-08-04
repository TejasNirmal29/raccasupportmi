// src/modules/inventory/service.mts

import type { JWTPayload } from "@/lib/jwt.mts";
import { prisma } from "@/lib/prisma.mts";
import { AppError } from "@/middlewares/error.middleware.mts";
import {
  AuditAction,
  ActorType,
  InventoryMovementType,
  WarrantyStatus,
  Prisma,
} from "@prisma/client.ts";
import AuditService from "@/utils/audit.service.mts";
import {
  resolveBranchFilter,
  assertUserCanAccessBranch,
  assertActorCanAccessCustomer,
} from "@/lib/branch-scope.mts";
import inventoryRepository from "./repository.mts";
import { computeWarrantyEnd } from "./warranty-status.mts";
import type { IInventorySerial } from "./interface.mts";
import type {
  CreateInventoryItemDtoType,
  UpdateInventoryItemDtoType,
  InventoryItemListQueryDtoType,
  InventorySerialLookupQueryDtoType,
  InventorySerialSearchQueryDtoType,
  RegisterSerialSaleDtoType,
  StockAdjustDtoType,
  AddInventorySerialsDtoType,
} from "./dto.mts";

function normalizeSerialNumbers(input: string[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];

  for (const raw of input) {
    const serial = raw.trim();
    if (!serial) continue;

    const key = serial.toLowerCase();
    if (seen.has(key)) {
      throw new AppError(`Duplicate serial number in request: ${serial}`, 400);
    }
    seen.add(key);
    result.push(serial);
  }

  if (result.length === 0) {
    throw new AppError("At least one serial number is required", 400);
  }

  return result;
}

function auditActorFields(actor: JWTPayload) {
  const isTech = actor.role === "TECHNICIAN";
  return {
    actorName: actor.name,
    actorType: isTech ? ActorType.TECHNICIAN : ActorType.USER,
    ...(isTech
      ? { performedByTechnicianId: actor.id }
      : { performedByUserId: actor.id }),
  };
}

/** Narrows the branch-scope filter shape returned by resolveBranchFilter(). */
function branchScopeFrom(
  filter: Record<string, unknown>,
): string | { in: string[] } | undefined {
  return "branchId" in filter
    ? (filter as { branchId: string | { in: string[] } }).branchId
    : undefined;
}

class InventoryService {
  private async ensureExists(id: string) {
    const item = await inventoryRepository.findById(id);
    if (!item) throw new AppError("Inventory item not found", 404);
    return item;
  }

  // ── Items ─────────────────────────────────────────────────────────────────

  async getAll(query: InventoryItemListQueryDtoType, actor: JWTPayload) {
    const branchFilter = await resolveBranchFilter(actor, query.branchId);
    const branchId = branchScopeFrom(branchFilter);
    const includeDeleted =
      Boolean(query.includeDeleted) && Boolean(actor.isSystemAdmin);

    return inventoryRepository.findAll({
      page: query.page,
      limit: query.limit,
      search: query.search,
      isActive: query.isActive,
      includeDeleted,
      productCategoryId: query.productCategoryId,
      ...(branchId !== undefined ? { branchId } : {}),
    });
  }

  async getById(id: string, actor?: JWTPayload, branchIdQuery?: string) {
    let scope: string | { in: string[] } | undefined;
    if (actor) {
      const branchFilter = await resolveBranchFilter(actor, branchIdQuery);
      scope = branchScopeFrom(branchFilter);
    } else if (branchIdQuery && branchIdQuery !== "all") {
      scope = branchIdQuery;
    }

    const item = await inventoryRepository.findById(id, false, scope);
    if (!item) throw new AppError("Inventory item not found", 404);
    return item;
  }

  async lookupBySerial(
    query: InventorySerialLookupQueryDtoType,
    actor: JWTPayload,
  ) {
    const branchFilter = await resolveBranchFilter(actor, query.branchId);
    const branchId = branchScopeFrom(branchFilter);

    const result = await inventoryRepository.findItemBySerialNumber(
      query.serial.trim(),
      branchId,
    );
    if (!result) {
      throw new AppError("No inventory item found for this serial number", 404);
    }
    return result;
  }

  async searchSerials(
    query: InventorySerialSearchQueryDtoType,
    actor: JWTPayload,
  ) {
    const branchFilter = await resolveBranchFilter(actor, query.branchId);
    const branchId = branchScopeFrom(branchFilter);

    return inventoryRepository.searchSerials({
      search: query.search,
      customerId: query.customerId,
      status: query.status,
      limit: query.limit,
      ...(branchId !== undefined ? { branchId } : {}),
    });
  }

  async listSerials(
    inventoryItemId: string,
    actor: JWTPayload,
    branchIdQuery?: string | null,
  ) {
    await this.ensureExists(inventoryItemId);
    const branchFilter = await resolveBranchFilter(actor, branchIdQuery);
    const branchId = branchScopeFrom(branchFilter);

    return inventoryRepository.findSerialsByItemId(
      inventoryItemId,
      false,
      branchId,
    );
  }

  async addSerials(
    inventoryItemId: string,
    dto: AddInventorySerialsDtoType,
    actor: JWTPayload,
    ip?: string,
  ) {
    const item = await this.ensureExists(inventoryItemId);
    await assertUserCanAccessBranch(actor, dto.branchId);
    const serialNumbers = normalizeSerialNumbers(dto.serialNumbers);

    const conflicts = await inventoryRepository.findConflictingSerials(serialNumbers);
    if (conflicts.length > 0) {
      throw new AppError(
        `Serial number already exists: ${conflicts[0]!.serialNumber}`,
        409,
      );
    }

    const serials = await inventoryRepository.addSerials(
      inventoryItemId,
      serialNumbers,
      dto.branchId,
    );

    void AuditService.log({
      action: AuditAction.INVENTORY_SERIAL_ADDED,
      entityType: "InventoryItem",
      entityId: inventoryItemId,
      ...auditActorFields(actor),
      detail: { sku: item.sku, serialNumbers, branchId: dto.branchId },
      ipAddress: ip,
    }).catch((err) => console.error("[audit] INVENTORY_SERIAL_ADDED failed:", err));

    return { item, serials };
  }

  async deleteSerial(
    inventoryItemId: string,
    serialId: string,
    actor: JWTPayload,
    ip?: string,
  ) {
    const item = await this.ensureExists(inventoryItemId);
    const serial = await inventoryRepository.findSerialById(serialId, inventoryItemId);
    if (!serial) throw new AppError("Serial number not found", 404);
    if (serial.branchId) {
      await assertUserCanAccessBranch(actor, serial.branchId);
    }

    await inventoryRepository.softDeleteSerial(serialId);

    void AuditService.log({
      action: AuditAction.INVENTORY_SERIAL_DELETED,
      entityType: "InventoryItem",
      entityId: inventoryItemId,
      ...auditActorFields(actor),
      detail: { sku: item.sku, serialNumber: serial.serialNumber, softDelete: true },
      ipAddress: ip,
    }).catch((err) => console.error("[audit] INVENTORY_SERIAL_DELETED failed:", err));

    return {
      item,
      serials: await inventoryRepository.findSerialsByItemId(
        inventoryItemId,
        false,
        serial.branchId ?? undefined,
      ),
    };
  }

  // ── Register sale + start warranty ──────────────────────────────────────
  //
  // Marks the chosen serials SOLD and upserts a Warranty record keyed on the
  // existing [customerId, serialNumber] unique constraint — the very same key
  // the standalone Warranty module uses — so tickets keep working with the
  // normal warranty lookup flow. `inventorySerialId` links the warranty back
  // to the exact serial that was sold. Everything runs in one transaction.

  async registerSale(
    inventoryItemId: string,
    dto: RegisterSerialSaleDtoType,
    actor: JWTPayload,
    ip?: string,
  ) {
    const item = await this.ensureExists(inventoryItemId);
    await assertUserCanAccessBranch(actor, dto.branchId);

    if (!item.productCategoryId) {
      throw new AppError(
        "This item is not linked to a product category. Assign one before registering a warranty sale.",
        400,
      );
    }
    const productCategoryId = item.productCategoryId;

    const customer = await assertActorCanAccessCustomer(actor, dto.customerId);

    const serialsOnItem = await inventoryRepository.findSerialsByItemId(
      inventoryItemId,
      false,
      dto.branchId,
    );
    const itemSerialIds = new Set(serialsOnItem.map((s) => s.id));
    const invalid = dto.serialIds.filter((id) => !itemSerialIds.has(id));
    if (invalid.length > 0) {
      throw new AppError(
        "One or more serials do not belong to this item/branch or are unavailable",
        400,
      );
    }
    for (const serial of serialsOnItem.filter((s) => dto.serialIds.includes(s.id))) {
      if (!serial.branchId || serial.branchId !== dto.branchId) {
        throw new AppError(
          `Serial ${serial.serialNumber} belongs to another branch`,
          403,
        );
      }
      if (serial.status !== "IN_STOCK") {
        throw new AppError(
          `Serial ${serial.serialNumber} is not in stock`,
          422,
        );
      }
    }

    const warrantyStart = dto.warrantyStart ?? dto.soldAt;
    const warrantyEnd = computeWarrantyEnd(warrantyStart, dto.warrantyMonths);
    const saleQty = dto.serialIds.length;

    let outcome: { serials: IInventorySerial[]; warrantyIds: string[] };
    try {
      outcome = await prisma.$transaction(async (tx) => {
        const updatedSerials = await inventoryRepository.markSerialsSold(
          dto.serialIds,
          {
            customerId: dto.customerId,
            soldAt: dto.soldAt,
          },
          tx,
        );

        await inventoryRepository.decrementBranchStockIfEnough(
          inventoryItemId,
          dto.branchId,
          saleQty,
          tx,
        );
        const stockAfter = await inventoryRepository.getBranchStock(
          inventoryItemId,
          dto.branchId,
          tx,
        );
        await inventoryRepository.createMovement(
          {
            inventoryItemId,
            branchId: dto.branchId,
            type: InventoryMovementType.SALE,
            quantity: saleQty,
            balanceAfter: Number(stockAfter?.quantity ?? 0),
            reason: "Register sale",
            referenceType: "InventorySale",
            createdByUserId: actor.role === "SUPER_ADMIN" ? actor.id : null,
          },
          tx,
        );

        const warrantyIds: string[] = [];
        for (const serial of updatedSerials) {
          const warranty = await this.upsertWarrantyForSerial(
            tx,
            serial,
            productCategoryId,
            actor,
            dto,
          );
          warrantyIds.push(warranty.id);
        }

        return { serials: updatedSerials, warrantyIds };
      });
    } catch (err) {
      if (err instanceof Error && err.message === "SERIAL_NOT_AVAILABLE") {
        throw new AppError(
          "One or more serials are not in stock or are unavailable for sale",
          422,
        );
      }
      if (err instanceof Error && err.message === "INSUFFICIENT_STOCK") {
        throw new AppError("Insufficient stock in this branch for sale", 400);
      }
      throw err;
    }

    void AuditService.log({
      action: AuditAction.INVENTORY_SALE_REGISTERED,
      entityType: "InventoryItemSerial",
      entityId: dto.serialIds.join(","),
      ...auditActorFields(actor),
      detail: {
        sku: item.sku,
        customerId: dto.customerId,
        customerName: customer.companyName,
        serialIds: dto.serialIds,
        warrantyIds: outcome.warrantyIds,
        warrantyMonths: dto.warrantyMonths,
        warrantyEnd,
        branchId: dto.branchId,
        quantity: saleQty,
      },
      ipAddress: ip,
    }).catch((err) => console.error("[audit] INVENTORY_SALE_REGISTERED failed:", err));

    return {
      item: await inventoryRepository.findById(inventoryItemId),
      serials: outcome.serials,
      warrantyIds: outcome.warrantyIds,
    };
  }

  /** Upserts (create-or-update) the Warranty tied to one sold serial. */
  private async upsertWarrantyForSerial(
    tx: Prisma.TransactionClient,
    serial: IInventorySerial,
    productCategoryId: string,
    actor: JWTPayload,
    dto: RegisterSerialSaleDtoType,
  ) {
    const startDate = dto.warrantyStart ?? dto.soldAt;
    const expiresAt =
      computeWarrantyEnd(startDate, dto.warrantyMonths);
    const periodYears = Math.floor(dto.warrantyMonths / 12);
    const periodMonths = dto.warrantyMonths % 12;

    const existing = await tx.warranty.findUnique({
      where: {
        customerId_serialNumber: {
          customerId: dto.customerId,
          serialNumber: serial.serialNumber,
        },
      },
    });

    if (existing) {
      return tx.warranty.update({
        where: { id: existing.id },
        data: {
          productCategoryId,
          description: dto.warrantyNotes ?? existing.description,
          startDate,
          periodYears,
          periodMonths,
          expiresAt,
          status: WarrantyStatus.ACTIVE,
          inventorySerialId: serial.id,
        },
      });
    }

    const counter = await tx.idCounter.upsert({
      where: { prefix: "WTY" },
      update: { lastValue: { increment: 1 } },
      create: { prefix: "WTY", lastValue: 1 },
      select: { lastValue: true },
    });
    const warrantyNo = `WTY-${String(counter.lastValue).padStart(5, "0")}`;

    return tx.warranty.create({
      data: {
        warrantyNo,
        customerId: dto.customerId,
        productCategoryId,
        serialNumber: serial.serialNumber,
        description: dto.warrantyNotes ?? null,
        startDate,
        periodYears,
        periodMonths,
        expiresAt,
        createdByUserId: actor.role === "SUPER_ADMIN" ? actor.id : null,
        createdByTechId: actor.role === "TECHNICIAN" ? actor.id : null,
        createdByActorName: actor.name,
        createdByActorType:
          actor.role === "TECHNICIAN" ? ActorType.TECHNICIAN : ActorType.USER,
        inventorySerialId: serial.id,
      },
    });
  }

  // ── Create / update / delete ─────────────────────────────────────────────

  async create(dto: CreateInventoryItemDtoType, actor: JWTPayload, ip?: string) {
    const conflict = await inventoryRepository.findBySku(dto.sku);
    if (conflict) throw new AppError("SKU already exists", 409);

    const item = await inventoryRepository.create({
      sku: dto.sku,
      name: dto.name,
      description: dto.description ?? null,
      unit: dto.unit ?? null,
      unitPrice: dto.unitPrice ?? null,
      reorderLevel: dto.reorderLevel ?? null,
      isActive: dto.isActive ?? true,
      productCategoryId: dto.productCategoryId ?? null,
    });

    void AuditService.log({
      action: AuditAction.INVENTORY_ITEM_CREATED,
      entityType: "InventoryItem",
      entityId: item.id,
      ...auditActorFields(actor),
      detail: { sku: item.sku, name: item.name },
      ipAddress: ip,
    }).catch((err) => console.error("[audit] INVENTORY_ITEM_CREATED failed:", err));

    return item;
  }

  async update(
    id: string,
    dto: UpdateInventoryItemDtoType,
    actor: JWTPayload,
    ip?: string,
  ) {
    await this.ensureExists(id);

    if (dto.sku) {
      const conflict = await inventoryRepository.findBySku(dto.sku, id);
      if (conflict) throw new AppError("SKU already exists", 409);
    }

    const item = await inventoryRepository.update(id, {
      ...(dto.sku !== undefined && { sku: dto.sku }),
      ...(dto.name !== undefined && { name: dto.name }),
      ...(dto.description !== undefined && { description: dto.description }),
      ...(dto.unit !== undefined && { unit: dto.unit }),
      ...(dto.unitPrice !== undefined && { unitPrice: dto.unitPrice }),
      ...(dto.reorderLevel !== undefined && { reorderLevel: dto.reorderLevel }),
      ...(dto.isActive !== undefined && { isActive: dto.isActive }),
      ...(dto.productCategoryId !== undefined && {
        productCategoryId: dto.productCategoryId,
      }),
    });

    void AuditService.log({
      action: AuditAction.INVENTORY_ITEM_UPDATED,
      entityType: "InventoryItem",
      entityId: item.id,
      ...auditActorFields(actor),
      detail: { changes: dto },
      ipAddress: ip,
    }).catch((err) => console.error("[audit] INVENTORY_ITEM_UPDATED failed:", err));

    return item;
  }

  async delete(id: string, actor: JWTPayload, ip?: string) {
    const existing = await this.ensureExists(id);
    await inventoryRepository.softDeleteItem(id);

    void AuditService.log({
      action: AuditAction.INVENTORY_ITEM_DELETED,
      entityType: "InventoryItem",
      entityId: id,
      ...auditActorFields(actor),
      detail: { sku: existing.sku, name: existing.name, softDelete: true },
      ipAddress: ip,
    }).catch((err) => console.error("[audit] INVENTORY_ITEM_DELETED failed:", err));
  }

  // ── Stock (bulk quantity, independent of serials) ────────────────────────

  private async adjustBranchStock(
    inventoryItemId: string,
    actor: JWTPayload,
    dto: StockAdjustDtoType,
    type: "ADD" | "SUBTRACT",
    ip?: string,
  ) {
    await this.ensureExists(inventoryItemId);
    await assertUserCanAccessBranch(actor, dto.branchId);

    const movementType =
      type === "ADD" ? InventoryMovementType.ADD : InventoryMovementType.SUBTRACT;

    let result: { quantity: unknown };
    try {
      result = await prisma.$transaction(async (tx) => {
      if (type === "SUBTRACT") {
        await inventoryRepository.decrementBranchStockIfEnough(
          inventoryItemId,
          dto.branchId,
          dto.quantity,
          tx,
        );
      } else {
        await inventoryRepository.incrementBranchStock(
          inventoryItemId,
          dto.branchId,
          dto.quantity,
          tx,
        );
      }

      const stock = await inventoryRepository.getBranchStock(
        inventoryItemId,
        dto.branchId,
        tx,
      );
      const next = Number(stock?.quantity ?? 0);

      await inventoryRepository.createMovement(
        {
          inventoryItemId,
          branchId: dto.branchId,
          type: movementType,
          quantity: dto.quantity,
          balanceAfter: next,
          reason: dto.reason,
          createdByUserId: actor.role === "SUPER_ADMIN" ? actor.id : null,
        },
        tx,
      );

      return stock ?? { quantity: next };
    });
    } catch (err) {
      if (err instanceof Error && err.message === "INSUFFICIENT_STOCK") {
        throw new AppError("Insufficient stock in this branch", 400);
      }
      throw err;
    }

    void AuditService.log({
      action:
        type === "ADD"
          ? AuditAction.INVENTORY_STOCK_ADDED
          : AuditAction.INVENTORY_STOCK_SUBTRACTED,
      entityType: "InventoryItem",
      entityId: inventoryItemId,
      ...auditActorFields(actor),
      detail: { branchId: dto.branchId, quantity: dto.quantity, reason: dto.reason },
      ipAddress: ip,
    }).catch((err) => console.error("[audit] stock adjust failed:", err));

    return {
      inventoryItemId,
      branchId: dto.branchId,
      quantity: Number(result.quantity),
    };
  }

  async addStock(
    inventoryItemId: string,
    dto: StockAdjustDtoType,
    actor: JWTPayload,
    ip?: string,
  ) {
    return this.adjustBranchStock(inventoryItemId, actor, dto, "ADD", ip);
  }

  async subtractStock(
    inventoryItemId: string,
    dto: StockAdjustDtoType,
    actor: JWTPayload,
    ip?: string,
  ) {
    return this.adjustBranchStock(inventoryItemId, actor, dto, "SUBTRACT", ip);
  }
}

export default new InventoryService();
