import {
  AppModule,
  ActorType,
  AuditAction,
  DeliveryChallanSignatoryMode,
  DeliveryChallanStatus,
  InventoryMovementType,
  Prisma,
} from "@prisma/client.ts";
import {
  hasModulePermission,
  loadPermissionsForActor,
  TECH_ALLOWED_MODULES,
} from "@/lib/module-permissions.mts";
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
  generateDeliveryChallanNo,
  lockDeliveryChallanCounter,
  peekNextDeliveryChallanNo,
} from "@/utils/generateEntityNo.mts";
import { validateAndApplyProductSnapshots } from "../inventory/product-validate.mts";
import quotationSettingsService from "../quotations/settings.service.mts";
import { settingsToOrgRecord } from "../quotations/quotation-letter-common.mts";
import { dualCreatorFields } from "@/utils/actor-creator.mts";
import deliveryChallanRepository, {
  deliveryChallanInclude,
  mapDeliveryChallan,
} from "./repository.mts";
import type {
  IDeliveryChallan,
  PaginatedDeliveryChallans,
} from "./interface.mts";
import {
  CreateDeliveryChallanDtoType,
  DEFAULT_DC_ACKNOWLEDGMENT,
  DeliveryChallanListQueryDtoType,
  UpdateDeliveryChallanDtoType,
  UpdateDeliveryChallanSettingsDtoType,
  DispatchDeliveryChallanDtoType,
} from "./dto.mts";
import {
  deleteStoredSignatory,
  resolveSignatoryAbsolutePath,
} from "./signatory-upload.mts";
import {
  generateDeliveryChallanPdf,
  deliveryChallanPdfFilename,
} from "./pdf/generateDeliveryChallanPDF.mts";
import { buildCourierTrackingLink } from "./tracking-link.mts";
import { deleteStoredPod, resolvePodAbsolutePath } from "./pod-upload.mts";

type LineInput = CreateDeliveryChallanDtoType["lineItems"][number];

function hasInventoryLinkedSerials(lines: LineInput[]) {
  return lines.some((line) =>
    (line.serials ?? []).some((serial) => Boolean(serial.inventorySerialId)),
  );
}

async function assertCanUseInventorySerials(actor: JWTPayload) {
  if (
    actor.role === "TECHNICIAN" &&
    !TECH_ALLOWED_MODULES.has(AppModule.INVENTORY)
  ) {
    throw new AppError("Forbidden: technicians cannot access Inventory", 403);
  }
  const permissions = await loadPermissionsForActor(actor);
  if (!hasModulePermission(permissions, AppModule.INVENTORY, "create")) {
    throw new AppError(
      "Forbidden: inventory serials require create permission on Inventory",
      403,
    );
  }
}

async function lockDeliveryChallanForMutation(
  tx: Prisma.TransactionClient,
  id: string,
) {
  await tx.$queryRaw`SELECT id FROM "delivery_challans" WHERE id = ${id} FOR UPDATE`;
  const row = await tx.deliveryChallan.findFirst({
    where: { id, isDeleted: false },
    include: deliveryChallanInclude,
  });
  if (!row) throw new AppError("Delivery challan not found", 404);
  return row;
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
  const inventorySerialIds = snapshotted.flatMap((line) =>
    (line.serials ?? [])
      .map((serial) => serial.inventorySerialId)
      .filter((id): id is string => Boolean(id)),
  );

  if (new Set(inventorySerialIds).size !== inventorySerialIds.length) {
    throw new AppError(
      "Duplicate inventory serial numbers are not allowed on the challan",
      400,
    );
  }

  const inventorySerialRows = inventorySerialIds.length
    ? await prisma.inventoryItemSerial.findMany({
        where: { id: { in: inventorySerialIds }, deletedAt: null },
        select: {
          id: true,
          productId: true,
          branchId: true,
          serialNumber: true,
          status: true,
        },
      })
    : [];
  const inventorySerialById = new Map(
    inventorySerialRows.map((serial) => [serial.id, serial]),
  );

  for (const line of snapshotted) {
    const serials = line.serials ?? [];
    for (const serial of serials) {
      if (!serial.inventorySerialId) continue;
      const inventorySerial = inventorySerialById.get(serial.inventorySerialId);
      if (!inventorySerial) {
        throw new AppError("One or more inventory serials were not found", 400);
      }
      if (line.productId && inventorySerial.productId !== line.productId) {
        throw new AppError(
          `Serial ${inventorySerial.serialNumber} does not belong to the selected product`,
          400,
        );
      }
      if (inventorySerial.branchId !== branchId) {
        throw new AppError(
          `Serial ${inventorySerial.serialNumber} belongs to another branch`,
          403,
        );
      }
      if (inventorySerial.status !== "IN_STOCK") {
        throw new AppError(
          `Serial ${inventorySerial.serialNumber} is not in stock`,
          422,
        );
      }
      serial.serialNumber = inventorySerial.serialNumber;
    }
    const serialNumbers = serials.map((s) => s.serialNumber.trim().toLowerCase());
    if (new Set(serialNumbers).size !== serialNumbers.length) {
      throw new AppError(
        "Duplicate serial numbers on the same line are not allowed",
        400,
      );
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
      podReminder: query.podReminder,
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

    if (hasInventoryLinkedSerials(dto.lineItems)) {
      await assertCanUseInventorySerials(actor);
    }
    const lines = await prepareLines(dto.lineItems, branchId);
    const dcSettings = await this.getOrCreateSettings();
    const signatoryName = dcSettings.defaultSignatoryName ?? null;
    const signatoryMode = dcSettings.defaultSignatoryImagePath
      ? DeliveryChallanSignatoryMode.IMAGE
      : DeliveryChallanSignatoryMode.EMPTY;

    const created = await prisma.$transaction(async (tx) => {
      const requestedDcNo = dto.dcNo?.trim();
      let dcNo: string;
      if (requestedDcNo) {
        await lockDeliveryChallanCounter(tx);
        const duplicate = await tx.deliveryChallan.findFirst({
          where: {
            branchId,
            dcNo: { equals: requestedDcNo, mode: "insensitive" },
          },
          select: { id: true },
        });
        if (duplicate) {
          throw new AppError(
            "Delivery challan number already exists for this branch",
            409,
          );
        }
        await bumpDeliveryChallanCounterIfNeeded(tx, branchId, requestedDcNo);
        dcNo = requestedDcNo;
      } else {
        dcNo = await generateDeliveryChallanNo(tx, branchId);
      }
      return tx.deliveryChallan.create({
        data: {
          dcNo,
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
          ...dualCreatorFields(actor),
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
    if (lines && hasInventoryLinkedSerials(lines)) {
      await assertCanUseInventorySerials(actor);
    }

    const updated = await prisma.$transaction(async (tx) => {
      const locked = await lockDeliveryChallanForMutation(tx, id);
      if (locked.status !== DeliveryChallanStatus.DRAFT) {
        throw new AppError("Only draft delivery challans can be edited", 422);
      }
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

    const updated = await prisma.$transaction(async (tx) => {
      const locked = await lockDeliveryChallanForMutation(tx, id);
      if (locked.status === DeliveryChallanStatus.DISPATCHED) {
        throw new AppError("Dispatched delivery challans cannot be deleted", 422);
      }
      return tx.deliveryChallan.update({
        where: { id },
        data: {
          isDeleted: true,
          deletedAt: new Date(),
          dcNo: freedDcNo,
        },
        include: deliveryChallanInclude,
      });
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

    const updated = await prisma.$transaction(async (tx) => {
      const locked = await lockDeliveryChallanForMutation(tx, id);
      if (locked.status !== DeliveryChallanStatus.DRAFT) {
        throw new AppError("Only draft delivery challans can be cancelled", 422);
      }
      return tx.deliveryChallan.update({
        where: { id },
        data: { status: DeliveryChallanStatus.CANCELLED },
        include: deliveryChallanInclude,
      });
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

  async dispatch(id: string, actor: JWTPayload, dto: DispatchDeliveryChallanDtoType): Promise<IDeliveryChallan> {
    await this.ensureExists(id, actor);
    const soldAt = new Date();
    await prisma.$transaction(async (tx) => {
      // The lock serializes dispatch against every draft mutation so the
      // serials, customer, and stock movement always describe the same DC.
      const full = await lockDeliveryChallanForMutation(tx, id);
      // Treat a retried dispatch as success without repeating stock movement.
      // The first committed dispatch remains authoritative for its logistics data.
      if (full.status === DeliveryChallanStatus.DISPATCHED) return full;
      if (full.status !== DeliveryChallanStatus.DRAFT) {
        throw new AppError("Only draft delivery challans can be dispatched", 422);
      }
        const linkedSerials = (full.lineItems ?? []).flatMap((line) =>
          (line.serials ?? [])
            .filter((serial) => serial.inventorySerialId)
            .map((serial) => serial.inventorySerialId!),
        );
        const uniqueLinkedSerialIds = [...new Set(linkedSerials)];
        if (uniqueLinkedSerialIds.length !== linkedSerials.length) {
          throw new AppError(
            "Duplicate inventory serial numbers are linked to this challan",
            400,
          );
        }

        if (uniqueLinkedSerialIds.length) {
          await assertCanUseInventorySerials(actor);
          const serialRows = await tx.inventoryItemSerial.findMany({
            where: {
              id: { in: uniqueLinkedSerialIds },
              branchId: full.branchId,
              deletedAt: null,
            },
            select: {
              id: true,
              productId: true,
              branchId: true,
              serialNumber: true,
              status: true,
            },
          });
          if (serialRows.length !== uniqueLinkedSerialIds.length) {
            throw new AppError("One or more inventory serials were not found", 400);
          }
          for (const serial of serialRows) {
            if (serial.branchId !== full.branchId) {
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

          const claimed = await tx.inventoryItemSerial.updateMany({
            where: {
              id: { in: uniqueLinkedSerialIds },
              branchId: full.branchId,
              status: "IN_STOCK",
              deletedAt: null,
            },
            data: {
              status: "SOLD",
              customerId: full.customerId,
              soldAt,
            },
          });
          if (claimed.count !== uniqueLinkedSerialIds.length) {
            throw new AppError("One or more inventory serials are no longer in stock", 422);
          }

          const quantityByProduct = new Map<string, number>();
          for (const serial of serialRows) {
            quantityByProduct.set(
              serial.productId,
              (quantityByProduct.get(serial.productId) ?? 0) + 1,
            );
          }

          for (const [productId, quantity] of quantityByProduct) {
            const stock = await tx.inventoryBranchStock.updateMany({
              where: {
                productId,
                branchId: full.branchId,
                quantity: { gte: quantity },
              },
              data: { quantity: { decrement: quantity } },
            });
            if (stock.count !== 1) {
              throw new AppError("Insufficient inventory stock for this challan", 422);
            }
            const stockAfter = await tx.inventoryBranchStock.findUnique({
              where: {
                productId_branchId: {
                  productId,
                  branchId: full.branchId,
                },
              },
              select: { quantity: true },
            });
            await tx.inventoryMovement.create({
              data: {
                productId,
                branchId: full.branchId,
                type: InventoryMovementType.SUBTRACT,
                quantity,
                balanceAfter: stockAfter?.quantity ?? 0,
                reason: `Delivery Challan ${full.dcNo}`,
                referenceType: "DeliveryChallan",
                referenceId: full.id,
                createdByUserId: actor.role === "TECHNICIAN" ? null : actor.id,
              },
            });
          }
        }

        // Dispatch dates are date-only values. Normalize in UTC so the
        // container's timezone cannot shift the stored calendar day.
        const dispatchDate = new Date(`${dto.dispatchDate}T00:00:00.000Z`);
        const podDueDate = new Date(dispatchDate);
        podDueDate.setUTCDate(podDueDate.getUTCDate() + 3);
        const claimed = await tx.deliveryChallan.updateMany({
          where: { id, status: DeliveryChallanStatus.DRAFT, isDeleted: false },
          data: {
            status: DeliveryChallanStatus.DISPATCHED,
            dispatchedAt: soldAt,
            dispatchDate,
            courierCompany: dto.courierCompany,
            courierOtherName: dto.courierOtherName ?? null,
            selfCompanyName: null,
            selfPersonName: dto.courierCompany === "SELF" ? dto.selfPersonName ?? null : null,
            docketNumber: dto.courierCompany === "SELF" ? null : dto.docketNumber ?? null,
            trackingLink: dto.courierCompany === "SELF"
              ? null
              : dto.trackingLink === undefined
              ? buildCourierTrackingLink(dto.courierCompany, dto.docketNumber ?? "")
              : dto.trackingLink,
            podDueDate,
            podStatus: "PENDING",
            podReceivedAt: null,
          },
        });
        if (claimed.count !== 1) {
          throw new AppError(
            "Only draft delivery challans can be dispatched",
            422,
          );
        }
      const auditActor = auditActorFields(actor);
      await tx.auditLog.create({
        data: {
          action: AuditAction.DELIVERY_CHALLAN_DISPATCHED,
          entityType: "DeliveryChallan",
          entityId: id,
          actorName: auditActor.actorName,
          actorType: auditActor.actorType,
          performedByUserId: actor.role === "TECHNICIAN" ? null : actor.id,
          performedByTechId: actor.role === "TECHNICIAN" ? actor.id : null,
          detail: { dcNo: full.dcNo, addWarranty: full.addWarranty },
        },
      });
      return full;
    });

    return this.ensureExists(id, actor);
  }

  async receivePod(
    id: string,
    storedPath: string,
    fileName: string,
    actor: JWTPayload,
  ): Promise<IDeliveryChallan> {
    let persisted = false;
    try {
      const existing = await this.ensureExists(id, actor);
      if (existing.status !== DeliveryChallanStatus.DISPATCHED) {
        throw new AppError("A signed POD can only close a dispatched delivery", 422);
      }
      if (existing.podFileName) {
        // A client may retry after the server committed but the response was lost.
        // Keep the original signed document authoritative and make the retry safe.
        await deleteStoredPod(storedPath);
        return existing;
      }

      const receivedAt = new Date();
      const claimed = await prisma.$transaction(async (tx) => {
        const updated = await tx.deliveryChallan.updateMany({
          where: {
            id,
            branchId: existing.branchId,
            status: DeliveryChallanStatus.DISPATCHED,
            podFileName: null,
            isDeleted: false,
          },
          data: {
            podStatus: "RECEIVED",
            podReceivedAt: receivedAt,
            podFilePath: storedPath,
            podFileName: fileName,
          },
        });
        if (updated.count !== 1) return false;

        const auditActor = auditActorFields(actor);
        await tx.auditLog.create({
          data: {
            action: AuditAction.DELIVERY_CHALLAN_POD_RECEIVED,
            entityType: "DeliveryChallan",
            entityId: id,
            actorName: auditActor.actorName,
            actorType: auditActor.actorType,
            performedByUserId: actor.role === "TECHNICIAN" ? null : actor.id,
            performedByTechId: actor.role === "TECHNICIAN" ? actor.id : null,
            detail: { dcNo: existing.dcNo, fileName, receivedAt: receivedAt.toISOString() },
          },
        });
        return true;
      });

      if (!claimed) {
        const current = await this.ensureExists(id, actor);
        if (current.status === DeliveryChallanStatus.DISPATCHED && current.podFileName) {
          await deleteStoredPod(storedPath);
          return current;
        }
        throw new AppError("Delivery was already closed or changed; refresh and try again", 409);
      }
      persisted = true;
      return await this.ensureExists(id, actor);
    } catch (error) {
      if (!persisted) await deleteStoredPod(storedPath);
      throw error;
    }
  }

  async getPodFile(id: string, actor: JWTPayload) {
    const row = await prisma.deliveryChallan.findFirst({
      where: { id, isDeleted: false },
      select: { branchId: true, podFilePath: true, podFileName: true },
    });
    if (!row) throw new AppError("Delivery challan not found", 404);
    await assertUserCanAccessBranch(actor, row.branchId);
    const absolutePath = resolvePodAbsolutePath(row.podFilePath);
    if (!absolutePath || !row.podFileName) throw new AppError("Signed POD file not found", 404);
    return { absolutePath, fileName: row.podFileName };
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
