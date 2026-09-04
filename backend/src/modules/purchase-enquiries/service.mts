// src/modules/purchase-enquiries/service.mts

import {
  ActorType,
  AuditAction,
  PurchaseEnquiryStatus,
  PurchaseOrderStatus,
} from "@prisma/client.ts";
import { prisma } from "@/lib/prisma.mts";
import { AppError } from "@/middlewares/error.middleware.mts";
import type { JWTPayload } from "@/lib/jwt.mts";
import {
  assertUserCanAccessBranch,
  resolveBranchFilter,
  resolveCreateBranchId,
} from "@/lib/branch-scope.mts";
import AuditService, {
  auditPerformerFields,
} from "@/utils/audit.service.mts";
import {
  generateEnquiryNo,
  generatePurchaseOrderNo,
} from "@/utils/generateEntityNo.mts";
import purchaseEnquiryRepository, {
  mapPurchaseEnquiry,
  purchaseEnquiryInclude,
} from "./repository.mts";
import type {
  IPurchaseEnquiry,
  PaginatedPurchaseEnquiries,
} from "./interface.mts";
import type {
  ConvertEnquiryDtoType,
  CreatePurchaseEnquiryDtoType,
  PurchaseEnquiryListQueryDtoType,
  UpdatePurchaseEnquiryDtoType,
} from "./dto.mts";
import type { IPurchaseOrder } from "../purchase-orders/interface.mts";
import {
  mapPurchaseOrder,
  purchaseOrderInclude,
} from "../purchase-orders/repository.mts";
import {
  assertEnquiryConvertible,
  assertEnquiryEditable,
  assertEnquirySendTransition,
  assertEnquiryCloseTransition,
} from "./status-transitions.mts";
import {
  createDraftEnquiryFromQuotationInTx,
} from "./from-quotation.mts";
import { validateAndApplyProductSnapshots } from "../inventory/product-validate.mts";
import inventoryService from "../inventory/service.mts";
import {
  productToPoLineSnapshot,
} from "../inventory/product-snapshot.mts";

function resolveActorType(actor: JWTPayload): ActorType {
  return actor.role === "TECHNICIAN" ? ActorType.TECHNICIAN : ActorType.USER;
}

function enquiryCreatorUserId(actor: JWTPayload): string | null {
  return actor.role === "TECHNICIAN" ? null : actor.id;
}

function purchaseOrderCreatorFields(actor: JWTPayload) {
  if (actor.role === "TECHNICIAN") {
    return { createdByUserId: null as string | null, createdByTechId: actor.id };
  }
  return { createdByUserId: actor.id, createdByTechId: null as string | null };
}

class PurchaseEnquiryService {
  private async ensureExists(
    id: string,
    actor?: JWTPayload,
  ): Promise<IPurchaseEnquiry> {
    const enquiry = await purchaseEnquiryRepository.findById(id);
    if (!enquiry) throw new AppError("Purchase enquiry not found", 404);
    if (actor) await assertUserCanAccessBranch(actor, enquiry.branchId);
    return enquiry;
  }

  async list(
    query: PurchaseEnquiryListQueryDtoType,
    actor: JWTPayload,
  ): Promise<PaginatedPurchaseEnquiries> {
    const branchFilter = await resolveBranchFilter(actor, query.branchId);
    const branchId =
      "branchId" in branchFilter ? branchFilter.branchId : undefined;

    return purchaseEnquiryRepository.findAll({
      page: query.page,
      limit: query.limit,
      search: query.search,
      status: query.status,
      vendorId: query.vendorId,
      branchId,
    });
  }

  async getById(id: string, actor: JWTPayload): Promise<IPurchaseEnquiry> {
    return this.ensureExists(id, actor);
  }

  async create(
    dto: CreatePurchaseEnquiryDtoType,
    actor: JWTPayload,
  ): Promise<IPurchaseEnquiry> {
    const branchId = await resolveCreateBranchId(actor, dto.branchId);

    if (dto.vendorId) {
      const vendor = await prisma.vendor.findFirst({
        where: { id: dto.vendorId, deletedAt: null },
        select: { id: true },
      });
      if (!vendor) throw new AppError("Vendor not found", 404);
    }

    const lineItems = await validateAndApplyProductSnapshots(
      dto.lineItems,
      "enquiry",
    );

    const row = await prisma.$transaction(async (tx) => {
      const enqNo = await generateEnquiryNo(tx);
      return tx.purchaseEnquiry.create({
        data: {
          enqNo,
          branchId,
          vendorId: dto.vendorId ?? null,
          status: PurchaseEnquiryStatus.DRAFT,
          subject: dto.subject ?? null,
          notes: dto.notes ?? null,
          issueDate: dto.issueDate,
          validUntil: dto.validUntil ?? null,
          createdByUserId: enquiryCreatorUserId(actor),
          lineItems: {
            create: lineItems.map((line, idx) => ({
              sortOrder: line.sortOrder ?? idx,
              productId: line.productId ?? null,
              description: line.description,
              sku: line.sku ?? null,
              hsnSac: line.hsnSac ?? null,
              uom: line.uom ?? null,
              quantity: line.quantity,
              notes: line.notes ?? null,
            })),
          },
        },
        include: purchaseEnquiryInclude,
      });
    });

    const actorType = resolveActorType(actor);
    void AuditService.log({
      action: AuditAction.PURCHASE_ENQUIRY_CREATED,
      entityType: "PurchaseEnquiry",
      entityId: row.id,
      actorName: actor.name,
      actorType,
      ...auditPerformerFields(actor, actorType),
      detail: { enqNo: row.enqNo, branchId },
    }).catch((err) =>
      console.error("[audit] PURCHASE_ENQUIRY_CREATED failed:", err),
    );

    return mapPurchaseEnquiry(row);
  }

  async createFromQuotation(
    quotationId: string,
    actor: JWTPayload,
  ): Promise<IPurchaseEnquiry> {
    const quotation = await prisma.quotation.findFirst({
      where: { id: quotationId, isDeleted: false },
      select: { id: true, branchId: true, status: true },
    });
    if (!quotation) throw new AppError("Quotation not found", 404);
    await assertUserCanAccessBranch(actor, quotation.branchId);

    const created = await prisma.$transaction(async (tx) => {
      const row = await createDraftEnquiryFromQuotationInTx(tx, quotationId, actor);
      return tx.purchaseEnquiry.findFirstOrThrow({
        where: { id: row.id },
        include: purchaseEnquiryInclude,
      });
    });

    return mapPurchaseEnquiry(created);
  }

  async update(
    id: string,
    dto: UpdatePurchaseEnquiryDtoType,
    actor: JWTPayload,
  ): Promise<IPurchaseEnquiry> {
    const existing = await this.ensureExists(id, actor);
    assertEnquiryEditable(existing.status);

    if (dto.branchId) {
      await assertUserCanAccessBranch(actor, dto.branchId);
    }

    if (dto.vendorId) {
      const vendor = await prisma.vendor.findFirst({
        where: { id: dto.vendorId, deletedAt: null },
        select: { id: true },
      });
      if (!vendor) throw new AppError("Vendor not found", 404);
    }

    let lineItems = dto.lineItems;
    if (dto.lineItems?.length) {
      lineItems = await validateAndApplyProductSnapshots(
        dto.lineItems,
        "enquiry",
      );
    }

    await prisma.$transaction(async (tx) => {
      if (lineItems?.length) {
        await tx.purchaseEnquiryLineItem.deleteMany({
          where: { enquiryId: id },
        });
      }

      await tx.purchaseEnquiry.update({
        where: { id },
        data: {
          ...(dto.branchId && { branchId: dto.branchId }),
          ...(dto.vendorId !== undefined && { vendorId: dto.vendorId }),
          ...(dto.subject !== undefined && { subject: dto.subject }),
          ...(dto.notes !== undefined && { notes: dto.notes }),
          ...(dto.issueDate && { issueDate: dto.issueDate }),
          ...(dto.validUntil !== undefined && { validUntil: dto.validUntil }),
          ...(lineItems?.length
            ? {
                lineItems: {
                  create: lineItems.map((line, idx) => ({
                    sortOrder: line.sortOrder ?? idx,
                    productId: line.productId ?? null,
                    description: line.description,
                    sku: line.sku ?? null,
                    hsnSac: line.hsnSac ?? null,
                    uom: line.uom ?? null,
                    quantity: line.quantity,
                    notes: line.notes ?? null,
                  })),
                },
              }
            : {}),
        },
      });
    });

    void AuditService.log({
      action: AuditAction.PURCHASE_ENQUIRY_UPDATED,
      entityType: "PurchaseEnquiry",
      entityId: id,
      actorName: actor.name,
      actorType: resolveActorType(actor),
      ...auditPerformerFields(actor, resolveActorType(actor)),
      detail: { changes: Object.keys(dto), enqNo: existing.enqNo },
    }).catch((err) =>
      console.error("[audit] PURCHASE_ENQUIRY_UPDATED failed:", err),
    );

    return this.getById(id, actor);
  }

  async send(id: string, actor: JWTPayload): Promise<IPurchaseEnquiry> {
    const existing = await this.ensureExists(id, actor);
    const nextStatus = assertEnquirySendTransition(existing.status);
    if (!existing.lineItems.length) {
      throw new AppError("Add at least one line item before sending", 400);
    }

    const updated = await purchaseEnquiryRepository.updateStatus(
      id,
      nextStatus,
    );

    void AuditService.log({
      action: AuditAction.PURCHASE_ENQUIRY_SENT,
      entityType: "PurchaseEnquiry",
      entityId: id,
      actorName: actor.name,
      actorType: resolveActorType(actor),
      ...auditPerformerFields(actor, resolveActorType(actor)),
      detail: { enqNo: existing.enqNo },
    }).catch((err) =>
      console.error("[audit] PURCHASE_ENQUIRY_SENT failed:", err),
    );

    return updated;
  }

  async close(id: string, actor: JWTPayload): Promise<IPurchaseEnquiry> {
    const existing = await this.ensureExists(id, actor);
    const nextStatus = assertEnquiryCloseTransition(existing.status);

    const updated = await purchaseEnquiryRepository.updateStatus(
      id,
      nextStatus,
    );

    void AuditService.log({
      action: AuditAction.PURCHASE_ENQUIRY_UPDATED,
      entityType: "PurchaseEnquiry",
      entityId: id,
      actorName: actor.name,
      actorType: resolveActorType(actor),
      ...auditPerformerFields(actor, resolveActorType(actor)),
      detail: { enqNo: existing.enqNo, action: "close" },
    }).catch((err) =>
      console.error("[audit] PURCHASE_ENQUIRY_UPDATED failed:", err),
    );

    return updated;
  }

  async convertToPurchaseOrder(
    id: string,
    dto: ConvertEnquiryDtoType,
    actor: JWTPayload,
  ): Promise<{ enquiry: IPurchaseEnquiry; purchaseOrder: IPurchaseOrder }> {
    const existing = await this.ensureExists(id, actor);

    if (existing.convertedPurchaseOrderId) {
      throw new AppError("Enquiry already converted to a purchase order", 400);
    }
    assertEnquiryConvertible(existing.status);

    const vendorId = dto.vendorId ?? existing.vendorId;
    if (!vendorId) {
      throw new AppError("Vendor is required to convert enquiry to PO", 400);
    }

    const vendor = await prisma.vendor.findFirst({
      where: { id: vendorId, deletedAt: null },
      select: { id: true, name: true, gstNumber: true },
    });
    if (!vendor) throw new AppError("Vendor not found", 404);

    const issueDate = new Date();
    const validUntil = new Date(issueDate);
    validUntil.setDate(validUntil.getDate() + 30);

    const productIds = existing.lineItems
      .map((l) => l.productId)
      .filter((id): id is string => Boolean(id));
    const products = await inventoryService.findActiveProductsByIds(productIds);
    const productsById = new Map(products.map((p) => [p.id, p]));

    const result = await prisma.$transaction(async (tx) => {
      const poNo = await generatePurchaseOrderNo(tx);
      const po = await tx.purchaseOrder.create({
        data: {
          poNo,
          branchId: existing.branchId,
          vendorId: vendor.id,
          status: PurchaseOrderStatus.DRAFT,
          issueDate,
          validUntil,
          notes: dto.notes ?? existing.notes ?? null,
          ...purchaseOrderCreatorFields(actor),
          lineItems: {
            create: existing.lineItems.map((line) => {
              const product = line.productId
                ? productsById.get(line.productId)
                : null;
              const snap = product ? productToPoLineSnapshot(product) : null;
              const unitPrice = snap?.unitPrice ?? 0;
              const gstRate = snap?.gstRate ?? 0;
              const qty = Number(line.quantity) || 0;
              const taxable = Math.round(qty * unitPrice * 100) / 100;
              const tax = Math.round(taxable * (gstRate / 100) * 100) / 100;
              return {
                sortOrder: line.sortOrder,
                lineType: "PRODUCT" as const,
                productId: line.productId,
                description: line.description,
                sku: line.sku ?? snap?.sku ?? null,
                hsnSac: line.hsnSac ?? snap?.hsnSac ?? null,
                uom: line.uom ?? snap?.uom ?? null,
                quantity: line.quantity,
                unitPrice,
                discountPercent: 0,
                taxableAmount: taxable,
                gstRate,
                cgst: 0,
                sgst: 0,
                igst: tax,
                lineTotal: Math.round((taxable + tax) * 100) / 100,
              };
            }),
          },
        },
        include: purchaseOrderInclude,
      });

      const enquiry = await tx.purchaseEnquiry.update({
        where: { id },
        data: {
          convertedPurchaseOrderId: po.id,
          vendorId: vendor.id,
          status: PurchaseEnquiryStatus.CLOSED,
        },
        include: purchaseEnquiryInclude,
      });

      return { enquiry, po };
    });

    void AuditService.log({
      action: AuditAction.PURCHASE_ENQUIRY_CONVERTED,
      entityType: "PurchaseEnquiry",
      entityId: id,
      actorName: actor.name,
      actorType: resolveActorType(actor),
      ...auditPerformerFields(actor, resolveActorType(actor)),
      detail: {
        enqNo: existing.enqNo,
        poId: result.po.id,
        poNo: result.po.poNo,
      },
    }).catch((err) =>
      console.error("[audit] PURCHASE_ENQUIRY_CONVERTED failed:", err),
    );

    return {
      enquiry: mapPurchaseEnquiry(result.enquiry),
      purchaseOrder: mapPurchaseOrder(result.po),
    };
  }

  async softDelete(id: string, actor: JWTPayload): Promise<IPurchaseEnquiry> {
    const existing = await this.ensureExists(id, actor);

    await prisma.purchaseEnquiry.update({
      where: { id },
      data: { isDeleted: true, deletedAt: new Date() },
    });

    void AuditService.log({
      action: AuditAction.PURCHASE_ENQUIRY_DELETED,
      entityType: "PurchaseEnquiry",
      entityId: id,
      actorName: actor.name,
      actorType: resolveActorType(actor),
      ...auditPerformerFields(actor, resolveActorType(actor)),
      detail: { enqNo: existing.enqNo },
    }).catch((err) =>
      console.error("[audit] PURCHASE_ENQUIRY_DELETED failed:", err),
    );

    return existing;
  }
}

export default new PurchaseEnquiryService();
