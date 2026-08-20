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
  StockAdjustDtoType,
  StockAddDtoType,
  StockOutDtoType,
  AddInventorySerialsDtoType,
  UpdateInventorySerialDtoType,
} from "./dto.mts";

type WarrantySaleFields = {
  customerId: string;
  soldAt: Date;
  warrantyMonths: number;
  warrantyStart?: Date;
  warrantyNotes?: string | null;
};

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

function stockOutSerialIds(dto: StockOutDtoType): string[] {
  return [...new Set(dto.serialIds ?? [])];
}

function isQuantityOnlyStockOut(dto: StockOutDtoType): boolean {
  return typeof dto.quantity === "number" && dto.quantity > 0;
}

function assertTechnicianCannotMutateItem(actor: JWTPayload) {
  if (actor.role === "TECHNICIAN") {
    throw new AppError(
      "Technicians cannot create, edit, or delete inventory items",
      403,
    );
  }
}

function assertTechnicianCannotEditSerial(actor: JWTPayload) {
  if (actor.role === "TECHNICIAN") {
    throw new AppError("Technicians cannot edit serial numbers", 403);
  }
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
      inventoryItemId: query.inventoryItemId,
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
    const serialNumbers = normalizeSerialNumbers(dto.serialNumbers);
    const result = await this.addStock(
      inventoryItemId,
      {
        branchId: dto.branchId,
        quantity: serialNumbers.length,
        serialNumbers,
        reason: null,
      },
      actor,
      ip,
    );
    return {
      item: await inventoryRepository.findById(inventoryItemId),
      serials: result.serials,
    };
  }

  async updateSerial(
    inventoryItemId: string,
    serialId: string,
    dto: UpdateInventorySerialDtoType,
    actor: JWTPayload,
    ip?: string,
  ) {
    assertTechnicianCannotEditSerial(actor);
    const item = await this.ensureExists(inventoryItemId);
    const serial = await inventoryRepository.findSerialById(
      serialId,
      inventoryItemId,
    );
    if (!serial) throw new AppError("Serial number not found", 404);
    if (serial.status !== "IN_STOCK") {
      throw new AppError("Only in-stock serials can be edited", 422);
    }
    if (serial.branchId) {
      await assertUserCanAccessBranch(actor, serial.branchId);
    }

    const [nextNumber] = normalizeSerialNumbers([dto.serialNumber]);
    if (!nextNumber) {
      throw new AppError("Serial number is required", 400);
    }
    if (nextNumber.toLowerCase() === serial.serialNumber.toLowerCase()) {
      return {
        item,
        serial,
        serials: await inventoryRepository.findSerialsByItemId(
          inventoryItemId,
          false,
          serial.branchId ?? undefined,
        ),
      };
    }

    const conflicts = await inventoryRepository.findConflictingSerials(
      [nextNumber],
      serialId,
    );
    if (conflicts.length > 0) {
      throw new AppError(
        `Serial number already exists: ${conflicts[0]!.serialNumber}`,
        409,
      );
    }

    const updated = await inventoryRepository.updateSerialNumber(
      serialId,
      nextNumber,
    );

    void AuditService.log({
      action: AuditAction.INVENTORY_ITEM_UPDATED,
      entityType: "InventoryItemSerial",
      entityId: serialId,
      ...auditActorFields(actor),
      detail: {
        sku: item.sku,
        from: serial.serialNumber,
        to: nextNumber,
      },
      ipAddress: ip,
    }).catch((err) =>
      console.error("[audit] INVENTORY_SERIAL_UPDATED failed:", err),
    );

    return {
      item,
      serial: updated,
      serials: await inventoryRepository.findSerialsByItemId(
        inventoryItemId,
        false,
        serial.branchId ?? undefined,
      ),
    };
  }

  async deleteSerial(
    inventoryItemId: string,
    serialId: string,
    actor: JWTPayload,
    ip?: string,
  ) {
    if (actor.role !== "TECHNICIAN" && !actor.isSystemAdmin) {
      throw new AppError(
        "Only a system admin or technician can retire serial numbers",
        403,
      );
    }
    const item = await this.ensureExists(inventoryItemId);
    const serial = await inventoryRepository.findSerialById(serialId, inventoryItemId);
    if (!serial) throw new AppError("Serial number not found", 404);
    if (serial.status !== "IN_STOCK") {
      throw new AppError("Only in-stock serials can be retired", 422);
    }
    if (serial.branchId) {
      await assertUserCanAccessBranch(actor, serial.branchId);
    }

    let stockAdjusted = false;
    await prisma.$transaction(async (tx) => {
      if (serial.branchId) {
        try {
          await inventoryRepository.decrementBranchStockIfEnough(
            inventoryItemId,
            serial.branchId,
            1,
            tx,
          );
          const stock = await inventoryRepository.getBranchStock(
            inventoryItemId,
            serial.branchId,
            tx,
          );
          await inventoryRepository.createMovement(
            {
              inventoryItemId,
              branchId: serial.branchId,
              type: InventoryMovementType.SUBTRACT,
              quantity: 1,
              balanceAfter: Number(stock?.quantity ?? 0),
              reason: "Serial retired",
              referenceType: "InventorySerial",
              referenceId: serialId,
              createdByUserId: actor.role === "SUPER_ADMIN" ? actor.id : null,
            },
            tx,
          );
          stockAdjusted = true;
        } catch (err) {
          // Legacy serials may exist without a matching qty row.
          if (!(err instanceof Error && err.message === "INSUFFICIENT_STOCK")) {
            throw err;
          }
        }
      }
      await inventoryRepository.softDeleteSerial(serialId, tx);
    });

    void AuditService.log({
      action: AuditAction.INVENTORY_SERIAL_DELETED,
      entityType: "InventoryItem",
      entityId: inventoryItemId,
      ...auditActorFields(actor),
      detail: {
        sku: item.sku,
        serialNumber: serial.serialNumber,
        branchId: serial.branchId,
        stockAdjusted,
        softDelete: true,
      },
      ipAddress: ip,
    }).catch((err) => console.error("[audit] INVENTORY_SERIAL_DELETED failed:", err));

    return {
      item: await inventoryRepository.findById(inventoryItemId),
      serials: await inventoryRepository.findSerialsByItemId(
        inventoryItemId,
        false,
        serial.branchId ?? undefined,
      ),
    };
  }

  /** Upserts (create-or-update) the Warranty tied to one sold serial. */
  private async upsertWarrantyForSerial(
    tx: Prisma.TransactionClient,
    serial: IInventorySerial,
    productCategoryId: string,
    actor: JWTPayload,
    dto: WarrantySaleFields,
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

  /**
   * Quantity-only out (no serial rows). Decrements branch stock by `quantity`
   * and writes movement + audit. Customer is optional; warranty is not
   * created here because Warranty.serialNumber is required.
   */
  private async executeQuantityStockOut(
    inventoryItemId: string,
    item: { sku: string; productCategoryId: string | null },
    dto: StockOutDtoType,
    actor: JWTPayload,
    ip?: string,
  ) {
    await assertUserCanAccessBranch(actor, dto.branchId);

    const saleQty = dto.quantity ?? 0;
    if (!Number.isInteger(saleQty) || saleQty < 1) {
      throw new AppError("Quantity must be a whole number greater than 0", 400);
    }

    const customerId = dto.customerId ?? null;
    if (dto.addWarranty) {
      throw new AppError(
        "Warranty can only be added when removing stock by serial number",
        400,
      );
    }

    const customer = customerId
      ? await assertActorCanAccessCustomer(actor, customerId)
      : null;

    const soldAt = dto.soldAt ?? new Date();
    const isSale = Boolean(customerId);

    try {
      await prisma.$transaction(async (tx) => {
        const serialCount = await inventoryRepository.countInStockSerials(
          inventoryItemId,
          dto.branchId,
          tx,
        );
        const stockBefore = await inventoryRepository.getBranchStock(
          inventoryItemId,
          dto.branchId,
          tx,
        );
        const branchQty = Number(stockBefore?.quantity ?? 0);
        const unserialized = Math.max(0, branchQty - serialCount);

        if (saleQty > unserialized) {
          if (serialCount > 0) {
            throw new AppError(
              `This branch has ${serialCount} serialized unit(s). Quantity-only out cannot exceed ${unserialized} (branch stock ${branchQty} minus serials). Use serial out to remove serialized stock.`,
              400,
            );
          }
          throw new AppError("Insufficient stock in this branch", 400);
        }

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
            type: isSale
              ? InventoryMovementType.SALE
              : InventoryMovementType.SUBTRACT,
            quantity: saleQty,
            balanceAfter: Number(stockAfter?.quantity ?? 0),
            reason:
              dto.reason ??
              (isSale ? "Stock out / sale" : "Stock out"),
            referenceType: isSale ? "Customer" : "InventoryOut",
            referenceId: customerId,
            createdByUserId: actor.role === "SUPER_ADMIN" ? actor.id : null,
          },
          tx,
        );
      });
    } catch (err) {
      if (err instanceof Error && err.message === "INSUFFICIENT_STOCK") {
        throw new AppError("Insufficient stock in this branch", 400);
      }
      throw err;
    }

    void AuditService.log({
      action: isSale
        ? AuditAction.INVENTORY_SALE_REGISTERED
        : AuditAction.INVENTORY_STOCK_SUBTRACTED,
      entityType: "InventoryItem",
      entityId: inventoryItemId,
      ...auditActorFields(actor),
      detail: {
        sku: item.sku,
        customerId,
        customerName: customer?.companyName ?? null,
        branchId: dto.branchId,
        quantity: saleQty,
        serialized: false,
        soldAt,
        reason: dto.reason ?? null,
      },
      ipAddress: ip,
    }).catch((err) =>
      console.error("[audit] quantity stock out failed:", err),
    );

    return {
      item: await inventoryRepository.findById(inventoryItemId),
      serials: [] as IInventorySerial[],
      warrantyIds: [] as string[],
      quantity: saleQty,
      branchId: dto.branchId,
    };
  }

  /**
   * Mark serials SOLD, decrement branch stock, optional warranty.
   * Used by item-scoped Out and global Out.
   */
  private async executeStockOut(
    inventoryItemId: string,
    item: { sku: string; productCategoryId: string | null },
    dto: StockOutDtoType,
    actor: JWTPayload,
    ip?: string,
  ) {
    await assertUserCanAccessBranch(actor, dto.branchId);

    const customerId = dto.customerId ?? null;
    const addWarranty = Boolean(dto.addWarranty);
    if (addWarranty && !customerId) {
      throw new AppError(
        "Customer is required when adding a warranty",
        400,
      );
    }

    const customer = customerId
      ? await assertActorCanAccessCustomer(actor, customerId)
      : null;

    if (isQuantityOnlyStockOut(dto)) {
      return this.executeQuantityStockOut(
        inventoryItemId,
        item,
        dto,
        actor,
        ip,
      );
    }

    const serialIds = stockOutSerialIds(dto);
    if (serialIds.length === 0) {
      throw new AppError("Select at least one serial", 400);
    }
    const serials = await inventoryRepository.findSerialsByIds(serialIds);
    if (serials.length !== serialIds.length) {
      throw new AppError("One or more serials were not found", 400);
    }

    for (const serial of serials) {
      if (serial.inventoryItemId !== inventoryItemId) {
        throw new AppError(
          `Serial ${serial.serialNumber} does not belong to this item`,
          400,
        );
      }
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

    const soldAt = dto.soldAt ?? new Date();
    const saleQty = serialIds.length;
    const productCategoryId = item.productCategoryId;
    if (addWarranty && !productCategoryId) {
      throw new AppError(
        "This item needs a product category to add a warranty. Turn off Add warranty, or assign a category first.",
        400,
      );
    }
    const shouldWarranty = addWarranty && Boolean(productCategoryId);
    const warrantyMonths = dto.warrantyMonths ?? 12;

    let outcome: { serials: IInventorySerial[]; warrantyIds: string[] };
    try {
      outcome = await prisma.$transaction(async (tx) => {
        const updatedSerials = await inventoryRepository.markSerialsSold(
          serialIds,
          { customerId, soldAt },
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
            type: customerId
              ? InventoryMovementType.SALE
              : InventoryMovementType.SUBTRACT,
            quantity: saleQty,
            balanceAfter: Number(stockAfter?.quantity ?? 0),
            reason: dto.reason ?? "Stock out",
            referenceType: customerId ? "Customer" : "InventoryOut",
            referenceId: customerId,
            createdByUserId: actor.role === "SUPER_ADMIN" ? actor.id : null,
          },
          tx,
        );

        const warrantyIds: string[] = [];
        if (shouldWarranty && productCategoryId) {
          const warrantyDto: WarrantySaleFields = {
            customerId: customerId!,
            soldAt,
            warrantyMonths,
            warrantyStart: dto.warrantyStart,
            warrantyNotes: dto.warrantyNotes,
          };
          for (const serial of updatedSerials) {
            const warranty = await this.upsertWarrantyForSerial(
              tx,
              serial,
              productCategoryId,
              actor,
              warrantyDto,
            );
            warrantyIds.push(warranty.id);
          }
        }

        return { serials: updatedSerials, warrantyIds };
      });
    } catch (err) {
      if (err instanceof Error && err.message === "SERIAL_NOT_AVAILABLE") {
        throw new AppError(
          "One or more serials are not in stock or are unavailable",
          422,
        );
      }
      if (err instanceof Error && err.message === "INSUFFICIENT_STOCK") {
        throw new AppError("Insufficient stock in this branch", 400);
      }
      throw err;
    }

    void AuditService.log({
      action: customerId
        ? AuditAction.INVENTORY_SALE_REGISTERED
        : AuditAction.INVENTORY_STOCK_SUBTRACTED,
      entityType: "InventoryItemSerial",
      entityId: serialIds.join(","),
      ...auditActorFields(actor),
      detail: {
        sku: item.sku,
        customerId,
        customerName: customer?.companyName ?? null,
        serialIds,
        warrantyIds: outcome.warrantyIds,
        addWarranty: shouldWarranty,
        warrantyMonths: shouldWarranty ? warrantyMonths : null,
        branchId: dto.branchId,
        quantity: saleQty,
      },
      ipAddress: ip,
    }).catch((err) => console.error("[audit] stock out failed:", err));

    return {
      item: await inventoryRepository.findById(inventoryItemId),
      serials: outcome.serials,
      warrantyIds: outcome.warrantyIds,
      quantity: saleQty,
      branchId: dto.branchId,
    };
  }

  async stockOutForItem(
    inventoryItemId: string,
    dto: StockOutDtoType,
    actor: JWTPayload,
    ip?: string,
  ) {
    const item = await this.ensureExists(inventoryItemId);
    if (isQuantityOnlyStockOut(dto)) {
      return this.executeQuantityStockOut(inventoryItemId, item, dto, actor, ip);
    }
    return this.executeStockOut(inventoryItemId, item, dto, actor, ip);
  }

  /**
   * Global Out: serialized units must share one item + match branch.
   * Quantity-only outs must include inventoryItemId.
   */
  async stockOut(dto: StockOutDtoType, actor: JWTPayload, ip?: string) {
    if (isQuantityOnlyStockOut(dto)) {
      const inventoryItemId = dto.inventoryItemId;
      if (!inventoryItemId) {
        throw new AppError(
          "Select an inventory item to remove quantity without serials",
          400,
        );
      }
      const item = await this.ensureExists(inventoryItemId);
      return this.executeQuantityStockOut(inventoryItemId, item, dto, actor, ip);
    }

    const serialIds = stockOutSerialIds(dto);
    const serials = await inventoryRepository.findSerialsByIds(serialIds);
    if (serials.length !== serialIds.length) {
      throw new AppError("One or more serials were not found", 400);
    }
    const itemIds = new Set(serials.map((s) => s.inventoryItemId));
    if (itemIds.size !== 1) {
      throw new AppError(
        "All selected serials must belong to the same inventory item",
        400,
      );
    }
    const inventoryItemId = serials[0]!.inventoryItemId;
    const item = await this.ensureExists(inventoryItemId);
    return this.executeStockOut(inventoryItemId, item, dto, actor, ip);
  }

  // ── Create / update / delete ─────────────────────────────────────────────

  async create(dto: CreateInventoryItemDtoType, actor: JWTPayload, ip?: string) {
    assertTechnicianCannotMutateItem(actor);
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
    assertTechnicianCannotMutateItem(actor);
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
    if (actor.role !== "SUPER_ADMIN" || !actor.isSystemAdmin) {
      throw new AppError("Only Super Admin can delete inventory items", 403);
    }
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

  // ── Stock (serial-driven add / out) ───────────────────────────────────────

  async addStock(
    inventoryItemId: string,
    dto: StockAddDtoType,
    actor: JWTPayload,
    ip?: string,
  ) {
    const item = await this.ensureExists(inventoryItemId);
    await assertUserCanAccessBranch(actor, dto.branchId);

    const serialNumbers = dto.serialNumbers
      ? normalizeSerialNumbers(dto.serialNumbers)
      : [];
    const hasSerialNumbers = serialNumbers.length > 0;

    // If serial numbers are provided, Zod already ensures qty matches serial count.
    if (hasSerialNumbers) {
      const conflicts =
        await inventoryRepository.findConflictingSerials(serialNumbers);
      if (conflicts.length > 0) {
        throw new AppError(
          `Serial number already exists: ${conflicts[0]!.serialNumber}`,
          409,
        );
      }
    }

    let result: { quantity: number; serials: IInventorySerial[] };
    try {
      result = await prisma.$transaction(async (tx) => {
        const serials = hasSerialNumbers
          ? await inventoryRepository.addSerials(
              inventoryItemId,
              serialNumbers,
              dto.branchId,
              tx,
            )
          : [];

        await inventoryRepository.incrementBranchStock(
          inventoryItemId,
          dto.branchId,
          dto.quantity,
          tx,
        );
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
            type: InventoryMovementType.ADD,
            quantity: dto.quantity,
            balanceAfter: next,
            reason: dto.reason,
            createdByUserId: actor.role === "SUPER_ADMIN" ? actor.id : null,
          },
          tx,
        );
        return { quantity: next, serials };
      });
    } catch (err) {
      if (
        err instanceof Prisma.PrismaClientKnownRequestError &&
        err.code === "P2002"
      ) {
        throw new AppError("Serial number already exists", 409);
      }
      throw err;
    }

    void AuditService.log({
      action: AuditAction.INVENTORY_STOCK_ADDED,
      entityType: "InventoryItem",
      entityId: inventoryItemId,
      ...auditActorFields(actor),
      detail: {
        sku: item.sku,
        branchId: dto.branchId,
        quantity: dto.quantity,
        ...(hasSerialNumbers ? { serialNumbers } : {}),
        reason: dto.reason,
      },
      ipAddress: ip,
    }).catch((err) => console.error("[audit] stock add failed:", err));

    return {
      inventoryItemId,
      branchId: dto.branchId,
      quantity: result.quantity,
      serials: result.serials,
    };
  }

  /** Quantity-only subtract (no customer / warranty). Same stock rules as Out. */
  async subtractStock(
    inventoryItemId: string,
    dto: StockAdjustDtoType,
    actor: JWTPayload,
    ip?: string,
  ) {
    const qty = Math.floor(Number(dto.quantity));
    if (!Number.isFinite(qty) || qty < 1) {
      throw new AppError("Quantity must be a whole number greater than 0", 400);
    }
    const item = await this.ensureExists(inventoryItemId);
    return this.executeQuantityStockOut(
      inventoryItemId,
      item,
      {
        branchId: dto.branchId,
        quantity: qty,
        reason: dto.reason,
        addWarranty: false,
      },
      actor,
      ip,
    );
  }
}

export default new InventoryService();
