import {
  ActorType,
  AuditAction,
  DeliveryChallanSignatoryMode,
  DeliveryChallanStatus,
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

async function prepareLines(lines: LineInput[]) {
  const snapshotted = await validateAndApplyProductSnapshots(
    lines,
    "enquiry",
  );

  for (const line of snapshotted) {
    const serials = line.serials ?? [];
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
        inventorySerialId: null,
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

    const lines = await prepareLines(dto.lineItems);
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
      ? await prepareLines(dto.lineItems)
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

  async dispatch(id: string, actor: JWTPayload): Promise<IDeliveryChallan> {
    const existing = await this.ensureExists(id, actor);
    if (existing.status !== DeliveryChallanStatus.DRAFT) {
      throw new AppError("Only draft delivery challans can be dispatched", 422);
    }

    const full = await this.ensureExists(id, actor);
    const soldAt = new Date();

    try {
      await prisma.$transaction(async (tx) => {
        const claimed = await tx.deliveryChallan.updateMany({
          where: { id, status: DeliveryChallanStatus.DRAFT, isDeleted: false },
          data: {
            status: DeliveryChallanStatus.DISPATCHED,
            dispatchedAt: soldAt,
          },
        });
        if (claimed.count !== 1) {
          throw new AppError(
            "Only draft delivery challans can be dispatched",
            422,
          );
        }
      });
    } catch (err) {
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
