import {
  ActorType,
  AuditAction,
  DeliveryChallanSignatoryMode,
  DeliveryChallanStatus,
  InventoryMovementType,
  Prisma,
  WarrantyStatus,
} from "@prisma/client.ts";
import { prisma } from "@/lib/prisma.mts";
import { AppError } from "@/middlewares/error.middleware.mts";
import type { JWTPayload } from "@/lib/jwt.mts";
import {
  assertActorCanAccessCustomer,
  assertUserCanAccessBranch,
  resolveBranchFilter,
  resolveCreateBranchId,
} from "@/lib/branch-scope.mts";
import AuditService from "@/utils/audit.service.mts";
import {
  bumpDeliveryChallanCounterIfNeeded,
  peekNextDeliveryChallanNo,
} from "@/utils/generateEntityNo.mts";
import { validateAndApplyProductSnapshots } from "../inventory/product-validate.mts";
import inventoryRepository from "../inventory/repository.mts";
import inventoryService from "../inventory/service.mts";
import { computeWarrantyEnd } from "../inventory/warranty-status.mts";
import quotationSettingsService from "../quotations/settings.service.mts";
import { settingsToOrgRecord } from "../quotations/quotation-letter-common.mts";
import type { IInventorySerial } from "../inventory/interface.mts";
import deliveryChallanRepository, {
  deliveryChallanInclude,
  mapDeliveryChallan,
} from "./repository.mts";
import type {
  IDeliveryChallan,
  PaginatedDeliveryChallans,
} from "./interface.mts";
import {
  AddDcInventorySerialsDtoType,
  CreateDeliveryChallanDtoType,
  DEFAULT_DC_ACKNOWLEDGMENT,
  DeliveryChallanListQueryDtoType,
  UpdateDeliveryChallanDtoType,
  UpdateDeliveryChallanSettingsDtoType,
} from "./dto.mts";
import {
  deleteStoredSignatory,
  resolveSignatoryAbsolutePath,
} from "./signatory-upload.mts";
import {
  generateDeliveryChallanPdf,
  deliveryChallanPdfFilename,
} from "./pdf/generateDeliveryChallanPDF.mts";

type LineInput = CreateDeliveryChallanDtoType["lineItems"][number];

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

function shippingFromDto(
  dto: CreateDeliveryChallanDtoType | UpdateDeliveryChallanDtoType,
  mode: "create" | "update",
) {
  const keys = [
    "shippingCompanyName",
    "shippingContactName",
    "shippingPhone",
    "shippingAddress",
    "shippingCity",
    "shippingState",
    "shippingPincode",
    "shippingGstNumber",
  ] as const;
  const out: Record<string, string | null> = {};
  for (const key of keys) {
    if (mode === "create" || dto[key] !== undefined) {
      out[key] = dto[key] ?? null;
    }
  }
  return out;
}

async function assertUniqueDcNo(
  dcNo: string,
  branchId: string,
  excludeId?: string,
) {
  const existing = await deliveryChallanRepository.findByDcNo(
    dcNo,
    branchId,
    excludeId,
  );
  if (existing) {
    throw new AppError(
      "Delivery challan number already exists for this branch",
      409,
    );
  }
}

function isDcNoOnlyUpdate(dto: UpdateDeliveryChallanDtoType): boolean {
  const keys = Object.keys(dto).filter(
    (key) => dto[key as keyof UpdateDeliveryChallanDtoType] !== undefined,
  );
  return keys.length === 1 && keys[0] === "dcNo" && Boolean(dto.dcNo?.trim());
}

async function prepareLines(lines: LineInput[], branchId: string) {
  const snapshotted = await validateAndApplyProductSnapshots(
    lines,
    "enquiry",
  );
  const productIds = [
    ...new Set(
      snapshotted
        .map((l) => l.productId)
        .filter((id): id is string => Boolean(id)),
    ),
  ];
  const products = await inventoryRepository.findActiveByIds(productIds);
  const productById = new Map(products.map((p) => [p.id, p]));

  // Resolve typed serials to in-stock inventory rows when the product tracks
  // stock by serial — otherwise dispatch would skip inventory updates.
  for (const line of snapshotted) {
    const product = line.productId ? productById.get(line.productId) : null;
    const serials = line.serials ?? [];
    if (
      !product?.trackInventory ||
      !product.requireSerialNumbers ||
      !line.productId ||
      serials.length === 0
    ) {
      continue;
    }

    const unresolved = serials.filter(
      (s) => !s.inventorySerialId && s.serialNumber?.trim(),
    );
    if (unresolved.length > 0) {
      const found = await inventoryRepository.findInStockSerialsByNumbers(
        line.productId,
        branchId,
        unresolved.map((s) => s.serialNumber.trim()),
      );
      const byNum = new Map(
        found.map((s) => [s.serialNumber.toLowerCase(), s]),
      );
      for (const s of unresolved) {
        const key = s.serialNumber.trim().toLowerCase();
        const hit = byNum.get(key);
        if (!hit) {
          throw new AppError(
            `Serial ${s.serialNumber.trim()} is not in stock for this product at this branch`,
            422,
          );
        }
        s.inventorySerialId = hit.id;
        s.serialNumber = hit.serialNumber;
      }
    }

    for (const s of serials) {
      if (!s.inventorySerialId) {
        throw new AppError(
          "Select in-stock inventory serials for this product",
          400,
        );
      }
    }
  }

  const allInventoryIds = snapshotted.flatMap((l) =>
    (l.serials ?? [])
      .map((s) => s.inventorySerialId)
      .filter((id): id is string => Boolean(id)),
  );
  const uniqueInvIds = [...new Set(allInventoryIds)];
  if (uniqueInvIds.length !== allInventoryIds.length) {
    throw new AppError(
      "The same inventory serial is used on more than one line",
      400,
    );
  }
  const inventorySerials =
    uniqueInvIds.length > 0
      ? await inventoryRepository.findSerialsByIds(uniqueInvIds)
      : [];
  if (inventorySerials.length !== uniqueInvIds.length) {
    throw new AppError("One or more inventory serials were not found", 400);
  }
  const serialById = new Map(inventorySerials.map((s) => [s.id, s]));

  for (const line of snapshotted) {
    const serials = line.serials ?? [];
    const product = line.productId ? productById.get(line.productId) : null;
    const invSerials = serials.filter((s) => s.inventorySerialId);

    if (invSerials.length && !line.productId) {
      throw new AppError(
        "Inventory serials require a product on the line",
        400,
      );
    }

    for (const s of invSerials) {
      const row = serialById.get(s.inventorySerialId!);
      if (!row) throw new AppError("Inventory serial not found", 400);
      if (row.productId !== line.productId) {
        throw new AppError(
          `Serial ${row.serialNumber} does not belong to this product`,
          400,
        );
      }
      if (!row.branchId || row.branchId !== branchId) {
        throw new AppError(
          `Serial ${row.serialNumber} belongs to another branch`,
          403,
        );
      }
      if (row.status !== "IN_STOCK") {
        throw new AppError(`Serial ${row.serialNumber} is not in stock`, 422);
      }
      s.serialNumber = row.serialNumber;
    }

    if (product?.requireSerialNumbers) {
      const qty = Number(line.quantity);
      if (!serials.length) {
        throw new AppError(
          "Serial numbers are required for this product",
          400,
        );
      }
      if (Number.isFinite(qty) && Math.abs(serials.length - qty) > 0.001) {
        throw new AppError(
          `Serial count (${serials.length}) must match quantity (${qty})`,
          400,
        );
      }
      if (
        product.trackInventory &&
        invSerials.length !== serials.length
      ) {
        throw new AppError(
          "Select in-stock inventory serials for each unit on this line",
          400,
        );
      }
    } else if (serials.length > 0) {
      const qty = Number(line.quantity);
      if (Number.isFinite(qty) && Math.abs(serials.length - qty) > 0.001) {
        throw new AppError(
          `Serial count (${serials.length}) must match quantity (${qty})`,
          400,
        );
      }
    }
  }

  return snapshotted;
}

function lineCreates(lines: LineInput[]) {
  return lines.map((line, index) => ({
    sortOrder: line.sortOrder ?? index,
    description: line.description,
    sku: line.sku ?? null,
    uom: line.uom ?? null,
    hsnSac: line.hsnSac ?? null,
    quantity: line.quantity,
    unitPrice: line.unitPrice ?? null,
    remark: line.remark,
    remarkOther: line.remark === "OTHERS" ? (line.remarkOther ?? null) : null,
    productId: line.productId ?? null,
    serials: {
      create: (line.serials ?? []).map((s) => ({
        inventorySerialId: s.inventorySerialId ?? null,
        serialNumber: s.serialNumber.trim(),
      })),
    },
  }));
}

async function upsertWarrantyForSerial(
  tx: Prisma.TransactionClient,
  serial: IInventorySerial,
  productCategoryId: string,
  actor: JWTPayload,
  customerId: string,
  soldAt: Date,
  warrantyMonthsInput?: number | null,
) {
  const warrantyMonths =
    warrantyMonthsInput && warrantyMonthsInput > 0
      ? Math.floor(warrantyMonthsInput)
      : 12;
  const startDate = soldAt;
  const expiresAt = computeWarrantyEnd(startDate, warrantyMonths);
  const periodYears = Math.floor(warrantyMonths / 12);
  const periodMonths = warrantyMonths % 12;

  const existing = await tx.warranty.findUnique({
    where: {
      customerId_serialNumber: {
        customerId,
        serialNumber: serial.serialNumber,
      },
    },
  });

  if (existing) {
    return tx.warranty.update({
      where: { id: existing.id },
      data: {
        productCategoryId,
        startDate,
        periodYears,
        periodMonths,
        expiresAt,
        status: WarrantyStatus.ACTIVE,
        inventorySerialId: serial.id,
        productId: serial.productId,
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
      customerId,
      productCategoryId,
      serialNumber: serial.serialNumber,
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
      productId: serial.productId,
    },
  });
}

class DeliveryChallanService {
  private async ensureExists(
    id: string,
    actor?: JWTPayload,
  ): Promise<IDeliveryChallan> {
    const row = await deliveryChallanRepository.findById(id);
    if (!row) throw new AppError("Delivery challan not found", 404);
    if (actor) await assertUserCanAccessBranch(actor, row.branchId);
    return row;
  }

  async peekNextDcNo(
    branchId: string | undefined,
    actor: JWTPayload,
  ): Promise<{ dcNo: string }> {
    const resolved = await resolveCreateBranchId(actor, branchId);
    await assertUserCanAccessBranch(actor, resolved);
    const dcNo = await prisma.$transaction((tx) =>
      peekNextDeliveryChallanNo(tx, resolved),
    );
    return { dcNo };
  }

  async list(
    query: DeliveryChallanListQueryDtoType,
    actor: JWTPayload,
  ): Promise<PaginatedDeliveryChallans> {
    const branchFilter = await resolveBranchFilter(actor, query.branchId);
    const branchId =
      "branchId" in branchFilter ? branchFilter.branchId : undefined;

    return deliveryChallanRepository.findAll({
      page: query.page,
      limit: query.limit,
      search: query.search,
      status: query.status,
      customerId: query.customerId,
      branchId,
    });
  }

  async getById(id: string, actor: JWTPayload): Promise<IDeliveryChallan> {
    return this.ensureExists(id, actor);
  }

  async create(
    dto: CreateDeliveryChallanDtoType,
    actor: JWTPayload,
  ): Promise<IDeliveryChallan> {
    const branchId = await resolveCreateBranchId(actor, dto.branchId);
    await assertActorCanAccessCustomer(actor, dto.customerId);
    await assertUniqueDcNo(dto.dcNo, branchId);

    const lines = await prepareLines(dto.lineItems, branchId);
    const dcSettings = await this.getOrCreateSettings();
    const signatoryName = dcSettings.defaultSignatoryName ?? null;
    const signatoryMode = dcSettings.defaultSignatoryImagePath
      ? DeliveryChallanSignatoryMode.IMAGE
      : DeliveryChallanSignatoryMode.EMPTY;

    const created = await prisma.$transaction(async (tx) => {
      await bumpDeliveryChallanCounterIfNeeded(tx, branchId, dto.dcNo);
      return tx.deliveryChallan.create({
        data: {
          dcNo: dto.dcNo.trim(),
          branchId,
          customerId: dto.customerId,
          challanDate: dto.challanDate,
          customerPoNumber: dto.customerPoNumber ?? null,
          customerPoDate: dto.customerPoDate ?? null,
          transportMode: dto.transportMode ?? null,
          addWarranty: dto.addWarranty ?? false,
          totalAmount: dto.totalAmount ?? null,
          notes: dto.notes ?? null,
          signatoryMode,
          signatoryName,
          createdByUserId: actor.role === "SUPER_ADMIN" ? actor.id : null,
          ...shippingFromDto(dto, "create"),
          lineItems: { create: lineCreates(lines) },
        },
        include: deliveryChallanInclude,
      });
    });

    void AuditService.log({
      action: AuditAction.DELIVERY_CHALLAN_CREATED,
      entityType: "DeliveryChallan",
      entityId: created.id,
      ...auditActorFields(actor),
      detail: { dcNo: created.dcNo, customerId: created.customerId, branchId },
    }).catch((err) => console.error("[audit] DC create failed:", err));

    return mapDeliveryChallan(created);
  }

  async update(
    id: string,
    dto: UpdateDeliveryChallanDtoType,
    actor: JWTPayload,
  ): Promise<IDeliveryChallan> {
    const existing = await this.ensureExists(id, actor);
    const branchId = existing.branchId;
    await assertUserCanAccessBranch(actor, branchId);

    if (existing.status === DeliveryChallanStatus.DISPATCHED) {
      if (!isDcNoOnlyUpdate(dto)) {
        throw new AppError(
          "Only the DC number can be changed on a dispatched challan",
          422,
        );
      }
      const nextDcNo = dto.dcNo!.trim();
      if (nextDcNo.toLowerCase() === existing.dcNo.toLowerCase()) {
        return existing;
      }
      await assertUniqueDcNo(nextDcNo, branchId, id);

      const updated = await prisma.$transaction(async (tx) => {
        await bumpDeliveryChallanCounterIfNeeded(tx, branchId, nextDcNo);
        return tx.deliveryChallan.update({
          where: { id },
          data: { dcNo: nextDcNo },
          include: deliveryChallanInclude,
        });
      });

      void AuditService.log({
        action: AuditAction.DELIVERY_CHALLAN_UPDATED,
        entityType: "DeliveryChallan",
        entityId: id,
        ...auditActorFields(actor),
        detail: { oldDcNo: existing.dcNo, dcNo: updated.dcNo, branchId },
      }).catch((err) => console.error("[audit] DC dcNo update failed:", err));

      return mapDeliveryChallan(updated);
    }

    if (existing.status !== DeliveryChallanStatus.DRAFT) {
      throw new AppError("Only draft delivery challans can be edited", 422);
    }

    if (dto.customerId) {
      await assertActorCanAccessCustomer(actor, dto.customerId);
    }
    if (dto.dcNo && dto.dcNo.trim().toLowerCase() !== existing.dcNo.toLowerCase()) {
      await assertUniqueDcNo(dto.dcNo, branchId, id);
    }

    const lines = dto.lineItems
      ? await prepareLines(dto.lineItems, branchId)
      : null;

    const updated = await prisma.$transaction(async (tx) => {
      if (dto.dcNo) {
        await bumpDeliveryChallanCounterIfNeeded(tx, branchId, dto.dcNo);
      }
      if (lines) {
        await tx.deliveryChallanLineItem.deleteMany({
          where: { deliveryChallanId: id },
        });
      }
      return tx.deliveryChallan.update({
        where: { id },
        data: {
          ...(dto.dcNo ? { dcNo: dto.dcNo.trim() } : {}),
          ...(dto.customerId ? { customerId: dto.customerId } : {}),
          ...(dto.challanDate ? { challanDate: dto.challanDate } : {}),
          ...(dto.customerPoNumber !== undefined
            ? { customerPoNumber: dto.customerPoNumber }
            : {}),
          ...(dto.customerPoDate !== undefined
            ? { customerPoDate: dto.customerPoDate }
            : {}),
          ...(dto.transportMode !== undefined
            ? { transportMode: dto.transportMode }
            : {}),
          ...(dto.addWarranty !== undefined
            ? { addWarranty: dto.addWarranty }
            : {}),
          ...(dto.totalAmount !== undefined
            ? { totalAmount: dto.totalAmount }
            : {}),
          ...(dto.notes !== undefined ? { notes: dto.notes } : {}),
          ...(dto.signatoryMode ? { signatoryMode: dto.signatoryMode } : {}),
          ...(dto.signatoryName !== undefined
            ? { signatoryName: dto.signatoryName }
            : {}),
          ...shippingFromDto(dto, "update"),
          ...(lines
            ? { lineItems: { create: lineCreates(lines) } }
            : {}),
        },
        include: deliveryChallanInclude,
      });
    });

    void AuditService.log({
      action: AuditAction.DELIVERY_CHALLAN_UPDATED,
      entityType: "DeliveryChallan",
      entityId: id,
      ...auditActorFields(actor),
      detail: { dcNo: updated.dcNo },
    }).catch((err) => console.error("[audit] DC update failed:", err));

    return mapDeliveryChallan(updated);
  }

  async softDelete(id: string, actor: JWTPayload): Promise<IDeliveryChallan> {
    const existing = await this.ensureExists(id, actor);
    if (existing.status === DeliveryChallanStatus.DISPATCHED) {
      throw new AppError("Dispatched delivery challans cannot be deleted", 422);
    }

    // Free the unique dcNo so a new challan can reuse the original number.
    const freedDcNo = `d.${id}`.slice(0, 40);

    const updated = await prisma.deliveryChallan.update({
      where: { id },
      data: {
        isDeleted: true,
        deletedAt: new Date(),
        dcNo: freedDcNo,
      },
      include: deliveryChallanInclude,
    });

    void AuditService.log({
      action: AuditAction.DELIVERY_CHALLAN_DELETED,
      entityType: "DeliveryChallan",
      entityId: id,
      ...auditActorFields(actor),
      detail: { dcNo: existing.dcNo },
    }).catch((err) => console.error("[audit] DC delete failed:", err));

    return mapDeliveryChallan(updated);
  }

  async cancel(id: string, actor: JWTPayload): Promise<IDeliveryChallan> {
    const existing = await this.ensureExists(id, actor);
    if (existing.status !== DeliveryChallanStatus.DRAFT) {
      throw new AppError("Only draft delivery challans can be cancelled", 422);
    }

    const updated = await prisma.deliveryChallan.update({
      where: { id },
      data: { status: DeliveryChallanStatus.CANCELLED },
      include: deliveryChallanInclude,
    });

    void AuditService.log({
      action: AuditAction.DELIVERY_CHALLAN_CANCELLED,
      entityType: "DeliveryChallan",
      entityId: id,
      ...auditActorFields(actor),
      detail: { dcNo: existing.dcNo },
    }).catch((err) => console.error("[audit] DC cancel failed:", err));

    return mapDeliveryChallan(updated);
  }

  async setSignatoryImage(
    id: string,
    storedPath: string,
    actor: JWTPayload,
  ): Promise<IDeliveryChallan> {
    const existing = await this.ensureExists(id, actor);
    if (existing.status !== DeliveryChallanStatus.DRAFT) {
      throw new AppError("Only draft delivery challans can be edited", 422);
    }
    if (existing.signatoryImagePath) {
      await deleteStoredSignatory(existing.signatoryImagePath);
    }
    const updated = await prisma.deliveryChallan.update({
      where: { id },
      data: {
        signatoryImagePath: storedPath,
        signatoryMode: DeliveryChallanSignatoryMode.IMAGE,
      },
      include: deliveryChallanInclude,
    });
    return mapDeliveryChallan(updated);
  }

  async clearSignatoryImage(
    id: string,
    actor: JWTPayload,
  ): Promise<IDeliveryChallan> {
    const existing = await this.ensureExists(id, actor);
    if (existing.status !== DeliveryChallanStatus.DRAFT) {
      throw new AppError("Only draft delivery challans can be edited", 422);
    }
    if (existing.signatoryImagePath) {
      await deleteStoredSignatory(existing.signatoryImagePath);
    }
    const updated = await prisma.deliveryChallan.update({
      where: { id },
      data: {
        signatoryImagePath: null,
        signatoryMode: DeliveryChallanSignatoryMode.EMPTY,
      },
      include: deliveryChallanInclude,
    });
    return mapDeliveryChallan(updated);
  }

  resolveSignatoryFile(storedPath: string | null) {
    const abs = resolveSignatoryAbsolutePath(storedPath);
    return abs;
  }

  async addInventorySerials(
    dto: AddDcInventorySerialsDtoType,
    actor: JWTPayload,
    ip?: string,
  ) {
    return inventoryService.addSerials(
      dto.productId,
      { serialNumbers: dto.serialNumbers, branchId: dto.branchId },
      actor,
      ip,
    );
  }

  async dispatch(id: string, actor: JWTPayload): Promise<IDeliveryChallan> {
    const existing = await this.ensureExists(id, actor);
    if (existing.status !== DeliveryChallanStatus.DRAFT) {
      throw new AppError("Only draft delivery challans can be dispatched", 422);
    }

    const full = await this.ensureExists(id, actor);
    const lines = full.lineItems ?? [];
    const soldAt = new Date();

    try {
      await prisma.$transaction(async (tx) => {
        const productIds = [
          ...new Set(
            lines
              .map((l) => l.productId)
              .filter((pid): pid is string => Boolean(pid)),
          ),
        ];
        const products = await inventoryRepository.findActiveByIds(productIds);
        const productById = new Map(products.map((p) => [p.id, p]));

        for (const line of lines) {
          const invIds = (line.serials ?? [])
            .map((s) => s.inventorySerialId)
            .filter((sid): sid is string => Boolean(sid));

          if (invIds.length > 0 && line.productId) {
            const serials = await inventoryRepository.findSerialsByIds(invIds);
            for (const serial of serials) {
              if (serial.status !== "IN_STOCK") {
                throw new AppError(
                  `Serial ${serial.serialNumber} is not in stock`,
                  422,
                );
              }
              if (serial.branchId !== full.branchId) {
                throw new AppError(
                  `Serial ${serial.serialNumber} belongs to another branch`,
                  403,
                );
              }
            }

            const updatedSerials = await inventoryRepository.markSerialsSold(
              invIds,
              { customerId: full.customerId, soldAt },
              tx,
            );
            await inventoryRepository.decrementBranchStockIfEnough(
              line.productId,
              full.branchId,
              invIds.length,
              tx,
            );
            const stockAfter = await inventoryRepository.getBranchStock(
              line.productId,
              full.branchId,
              tx,
            );
            await inventoryRepository.createMovement(
              {
                productId: line.productId,
                branchId: full.branchId,
                type: InventoryMovementType.SALE,
                quantity: invIds.length,
                balanceAfter: Number(stockAfter?.quantity ?? 0),
                reason: `Delivery challan ${full.dcNo}`,
                referenceType: "DeliveryChallan",
                referenceId: full.id,
                createdByUserId:
                  actor.role === "SUPER_ADMIN" ? actor.id : null,
              },
              tx,
            );

            const product = productById.get(line.productId);
            const shouldWarranty =
              full.addWarranty &&
              line.remark === "REGULAR_SALES" &&
              Boolean(product?.productCategoryId);
            if (shouldWarranty && product?.productCategoryId) {
              for (const serial of updatedSerials) {
                await upsertWarrantyForSerial(
                  tx,
                  serial,
                  product.productCategoryId,
                  actor,
                  full.customerId,
                  soldAt,
                  product.defaultWarrantyMonths,
                );
              }
            }
            continue;
          }

          const product = line.productId
            ? productById.get(line.productId)
            : null;
          if (
            product?.trackInventory &&
            product.requireSerialNumbers
          ) {
            throw new AppError(
              `Line "${line.description}" requires in-stock inventory serials before dispatch`,
              422,
            );
          }
          if (
            product &&
            product.trackInventory &&
            !product.requireSerialNumbers &&
            invIds.length === 0
          ) {
            const qty = Number(line.quantity);
            await inventoryRepository.decrementBranchStockIfEnough(
              product.id,
              full.branchId,
              qty,
              tx,
            );
            const stockAfter = await inventoryRepository.getBranchStock(
              product.id,
              full.branchId,
              tx,
            );
            await inventoryRepository.createMovement(
              {
                productId: product.id,
                branchId: full.branchId,
                type: InventoryMovementType.SALE,
                quantity: qty,
                balanceAfter: Number(stockAfter?.quantity ?? 0),
                reason: `Delivery challan ${full.dcNo}`,
                referenceType: "DeliveryChallan",
                referenceId: full.id,
                createdByUserId:
                  actor.role === "SUPER_ADMIN" ? actor.id : null,
              },
              tx,
            );
          }
        }

        await tx.deliveryChallan.update({
          where: { id },
          data: {
            status: DeliveryChallanStatus.DISPATCHED,
            dispatchedAt: soldAt,
          },
        });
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
      action: AuditAction.DELIVERY_CHALLAN_DISPATCHED,
      entityType: "DeliveryChallan",
      entityId: id,
      ...auditActorFields(actor),
      detail: { dcNo: full.dcNo, addWarranty: full.addWarranty },
    }).catch((err) => console.error("[audit] DC dispatch failed:", err));

    return this.ensureExists(id, actor);
  }

  async exportPdf(
    id: string,
    actor: JWTPayload,
  ): Promise<{ buffer: Buffer; filename: string }> {
    const dc = await this.ensureExists(id, actor);
    const settings = await quotationSettingsService.getOrCreate();
    const dcSettings = await this.getOrCreateSettings();
    const buffer = await generateDeliveryChallanPdf({
      dc,
      settings,
      orgRecord: settingsToOrgRecord(settings),
      dcSettings,
    });
    const filename = deliveryChallanPdfFilename(
      dc.customer?.companyName ?? "Customer",
      dc.challanDate,
    );
    return { buffer, filename };
  }

  private mapSettings(row: {
    defaultRemark: string;
    defaultAddWarranty: boolean;
    defaultUom: string | null;
    defaultTransportMode: string | null;
    acknowledgmentText: string | null;
    defaultSignatoryName: string | null;
    defaultSignatoryImagePath: string | null;
    letterheadPath: string | null;
  }) {
    return {
      defaultRemark: row.defaultRemark,
      defaultAddWarranty: row.defaultAddWarranty,
      defaultUom: row.defaultUom ?? "No.",
      defaultTransportMode: row.defaultTransportMode,
      acknowledgmentText:
        row.acknowledgmentText?.trim() || DEFAULT_DC_ACKNOWLEDGMENT,
      defaultSignatoryName: row.defaultSignatoryName,
      defaultSignatoryImagePath: row.defaultSignatoryImagePath,
      letterheadPath: row.letterheadPath,
    };
  }

  async getOrCreateSettings() {
    const existing = await prisma.deliveryChallanSettings.findUnique({
      where: { id: "default" },
    });
    if (existing) return this.mapSettings(existing);
    const created = await prisma.deliveryChallanSettings.create({
      data: {
        id: "default",
        acknowledgmentText: DEFAULT_DC_ACKNOWLEDGMENT,
      },
    });
    return this.mapSettings(created);
  }

  async updateSettings(
    dto: UpdateDeliveryChallanSettingsDtoType,
    actor: JWTPayload,
  ) {
    await this.getOrCreateSettings();
    const updated = await prisma.deliveryChallanSettings.update({
      where: { id: "default" },
      data: {
        ...(dto.defaultRemark !== undefined && {
          defaultRemark: dto.defaultRemark,
        }),
        ...(dto.defaultAddWarranty !== undefined && {
          defaultAddWarranty: dto.defaultAddWarranty,
        }),
        ...(dto.defaultUom !== undefined && { defaultUom: dto.defaultUom }),
        ...(dto.defaultTransportMode !== undefined && {
          defaultTransportMode: dto.defaultTransportMode,
        }),
        ...(dto.acknowledgmentText !== undefined && {
          acknowledgmentText: dto.acknowledgmentText,
        }),
        ...(dto.defaultSignatoryName !== undefined && {
          defaultSignatoryName: dto.defaultSignatoryName,
        }),
      },
    });
    void AuditService.log({
      action: AuditAction.DELIVERY_CHALLAN_SETTINGS_UPDATED,
      entityType: "DeliveryChallanSettings",
      entityId: "default",
      ...auditActorFields(actor),
      detail: dto as Record<string, unknown>,
    }).catch((err) => console.error("[audit] DC settings failed:", err));
    return this.mapSettings(updated);
  }

  async setSettingsImage(
    field: "letterheadPath" | "defaultSignatoryImagePath",
    storedPath: string,
    actor: JWTPayload,
  ) {
    const current = await prisma.deliveryChallanSettings.findUnique({
      where: { id: "default" },
    });
    if (!current) await this.getOrCreateSettings();
    const prev = current?.[field];
    if (prev) await deleteStoredSignatory(prev);
    const updated = await prisma.deliveryChallanSettings.update({
      where: { id: "default" },
      data: { [field]: storedPath },
    });
    void AuditService.log({
      action: AuditAction.DELIVERY_CHALLAN_SETTINGS_UPDATED,
      entityType: "DeliveryChallanSettings",
      entityId: "default",
      ...auditActorFields(actor),
      detail: { field, storedPath },
    }).catch((err) => console.error("[audit] DC settings image failed:", err));
    return this.mapSettings(updated);
  }

  async clearSettingsImage(
    field: "letterheadPath" | "defaultSignatoryImagePath",
    actor: JWTPayload,
  ) {
    const current = await this.getOrCreateSettings();
    const prev =
      field === "letterheadPath"
        ? current.letterheadPath
        : current.defaultSignatoryImagePath;
    if (prev) await deleteStoredSignatory(prev);
    const updated = await prisma.deliveryChallanSettings.update({
      where: { id: "default" },
      data: { [field]: null },
    });
    void AuditService.log({
      action: AuditAction.DELIVERY_CHALLAN_SETTINGS_UPDATED,
      entityType: "DeliveryChallanSettings",
      entityId: "default",
      ...auditActorFields(actor),
      detail: { field, cleared: true },
    }).catch((err) => console.error("[audit] DC settings image clear failed:", err));
    return this.mapSettings(updated);
  }
}

export default new DeliveryChallanService();
