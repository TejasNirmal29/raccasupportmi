// src/modules/purchase-orders/service.mts

import {
  ActorType,
  AuditAction,
  InventoryMovementType,
  Prisma,
  PurchaseOrderStatus,
  QuotationStatus,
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
import { generatePurchaseOrderNo } from "@/utils/generateEntityNo.mts";
import {
  computeQuotationTotals,
  extractGstStateCode,
  type QuotationTotals,
} from "../quotations/gst.mts";
import quotationSettingsService from "../quotations/settings.service.mts";
import purchaseOrderRepository, {
  mapPurchaseOrder,
  purchaseOrderInclude,
} from "./repository.mts";
import {
  assertApproveTransition,
  assertEditStatusTransition,
  assertPurchaseOrderDeletable,
  assertPurchaseOrderEditable,
  assertRejectTransition,
  assertSubmitTransition,
} from "./status-transitions.mts";
import type { IPurchaseOrder, PaginatedPurchaseOrders } from "./interface.mts";
import type {
  CreateFromQuotationDtoType,
  CreatePurchaseOrderDtoType,
  PurchaseOrderListQueryDtoType,
  PurchaseOrderTransitionDtoType,
  ReceivePurchaseOrderDtoType,
  UpdatePurchaseOrderDtoType,
} from "./dto.mts";
import type { PurchaseOrderExportContext } from "./pdf/types.mts";
import {
  generatePurchaseOrderPdf,
  purchaseOrderPdfFilename,
} from "./pdf/generatePurchaseOrderPDF.mts";
import { settingsToOrgRecord } from "../quotations/quotation-letter-common.mts";
import { resolveCompanyStateFromGstCode } from "../quotations/gst-state-codes.mts";
import inventoryRepository from "../inventory/repository.mts";
import { validateAndApplyProductSnapshots } from "../inventory/product-validate.mts";

function resolveActorType(actor: JWTPayload): ActorType {
  return actor.role === "TECHNICIAN" ? ActorType.TECHNICIAN : ActorType.USER;
}

/** Map JWT actor to PurchaseOrder createdBy* FK fields (User vs Technician). */
function purchaseOrderCreatorFields(actor: JWTPayload) {
  if (actor.role === "TECHNICIAN") {
    return { createdByUserId: null as string | null, createdByTechId: actor.id };
  }
  return { createdByUserId: actor.id, createdByTechId: null as string | null };
}

interface PoLineInput {
  sortOrder?: number;
  lineType?: "PRODUCT" | "CONFIG";
  description: string;
  sku?: string | null;
  uom?: string | null;
  hsnSac?: string | null;
  quantity: number;
  unitPrice: number;
  discountPercent?: number;
  gstRate?: number;
  productId?: string | null;
}

function computePoTotals(
  lineItems: PoLineInput[],
  options: {
    companyGstState?: string | null;
    vendorGstNumber?: string | null;
    placeOfSupply?: string | null;
  },
): QuotationTotals {
  return computeQuotationTotals(
    lineItems.map((item) => ({
      sortOrder: item.sortOrder,
      lineType: item.lineType ?? "PRODUCT",
      description: item.description,
      sku: item.sku ?? null,
      uom: item.uom ?? null,
      hsnSac: item.hsnSac ?? null,
      quantity: item.quantity,
      unitPrice: item.unitPrice,
      discountPercent: item.discountPercent ?? 0,
      gstRate: item.gstRate ?? 0,
      productId: item.productId ?? null,
    })),
    {
      companyGstState: options.companyGstState,
      customerGstNumber: options.vendorGstNumber,
      placeOfSupply: options.placeOfSupply,
      gstEnabled: true,
    },
  );
}

type AddressInput = Partial<{
  billingCompanyName: string | null;
  billingContactName: string | null;
  billingPhone: string | null;
  billingAddress: string | null;
  billingCity: string | null;
  billingState: string | null;
  billingPincode: string | null;
  billingGstNumber: string | null;
}>;

/** PO uses a single company address; shipping columns stay in sync for DB compatibility. */
function resolveCompanyAddress(
  dto: AddressInput,
  fallbackCompanyName: string | null,
) {
  const billingCompanyName = dto.billingCompanyName ?? fallbackCompanyName ?? null;
  const billingContactName = dto.billingContactName ?? null;
  const billingPhone = dto.billingPhone ?? null;
  const billingAddress = dto.billingAddress ?? null;
  const billingCity = dto.billingCity ?? null;
  const billingState = dto.billingState ?? null;
  const billingPincode = dto.billingPincode ?? null;
  const billingGstNumber = dto.billingGstNumber ?? null;

  return {
    billingCompanyName,
    billingContactName,
    billingPhone,
    billingAddress,
    billingCity,
    billingState,
    billingPincode,
    billingGstNumber,
    shippingSameAsBilling: true,
    shippingCompanyName: billingCompanyName,
    shippingContactName: billingContactName,
    shippingPhone: billingPhone,
    shippingAddress: billingAddress,
    shippingCity: billingCity,
    shippingState: billingState,
    shippingPincode: billingPincode,
    shippingGstNumber: billingGstNumber,
  };
}

async function deliveryAddressFromBranch(
  branchId: string,
  dto: AddressInput,
) {
  const [branch, settings] = await Promise.all([
    prisma.branch.findUnique({
      where: { id: branchId },
      select: { name: true, city: true, address: true, phone: true },
    }),
    quotationSettingsService.getOrCreate(),
  ]);
  const gstin = dto.billingGstNumber ?? settings.companyGstin ?? null;
  const gstState = gstin
    ? resolveCompanyStateFromGstCode(gstin.slice(0, 2))
    : null;
  return resolveCompanyAddress(
    {
      billingCompanyName:
        dto.billingCompanyName ?? settings.companyName ?? branch?.name ?? null,
      billingContactName: dto.billingContactName ?? null,
      billingPhone: dto.billingPhone ?? branch?.phone ?? settings.companyPhone ?? null,
      billingAddress: dto.billingAddress ?? branch?.address ?? null,
      billingCity: dto.billingCity ?? branch?.city ?? null,
      billingState: dto.billingState ?? gstState ?? settings.companyState ?? null,
      billingPincode: dto.billingPincode ?? null,
      billingGstNumber: gstin,
    },
    settings.companyName ?? branch?.name ?? null,
  );
}

const lineItemCreateData = (
  line: QuotationTotals["lineItems"][number] & { productId?: string | null },
) => ({
  sortOrder: line.sortOrder,
  lineType: (line.lineType ?? "PRODUCT") as "PRODUCT" | "CONFIG",
  productId: line.productId ?? null,
  description: line.description,
  sku: line.sku ?? null,
  uom: line.uom ?? null,
  hsnSac: line.hsnSac ?? null,
  quantity: line.quantity,
  unitPrice: line.unitPrice,
  discountPercent: line.discountPercent ?? 0,
  taxableAmount: line.taxableAmount,
  gstRate: line.gstRate,
  cgst: line.cgst,
  sgst: line.sgst,
  igst: line.igst,
  lineTotal: line.lineTotal,
});

class PurchaseOrderService {
  private async ensureExists(
    id: string,
    actor?: JWTPayload,
  ): Promise<IPurchaseOrder> {
    const po = await purchaseOrderRepository.findById(id);
    if (!po) throw new AppError("Purchase order not found", 404);
    if (actor) await assertUserCanAccessBranch(actor, po.branchId);
    return po;
  }

  private async resolveVendor(vendorId: string) {
    const vendor = await prisma.vendor.findFirst({
      where: { id: vendorId, deletedAt: null },
      select: { id: true, name: true, gstNumber: true, city: true },
    });
    if (!vendor) throw new AppError("Vendor not found", 404);
    return vendor;
  }

  async list(
    query: PurchaseOrderListQueryDtoType,
    actor: JWTPayload,
  ): Promise<PaginatedPurchaseOrders> {
    const branchFilter = await resolveBranchFilter(actor, query.branchId);
    const branchId =
      "branchId" in branchFilter ? branchFilter.branchId : undefined;

    return purchaseOrderRepository.findAll({
      page: query.page,
      limit: query.limit,
      search: query.search,
      status: query.status,
      vendorId: query.vendorId,
      branchId,
    });
  }

  async getById(id: string, actor: JWTPayload): Promise<IPurchaseOrder> {
    return this.ensureExists(id, actor);
  }

  async create(
    dto: CreatePurchaseOrderDtoType,
    actor: JWTPayload,
  ): Promise<IPurchaseOrder> {
    const vendor = await this.resolveVendor(dto.vendorId);
    const branchId = await resolveCreateBranchId(actor, dto.branchId);

    const companyGstState = await quotationSettingsService.resolveCompanyGstState();
    const settings = await quotationSettingsService.getOrCreate();

    const placeOfSupply =
      dto.placeOfSupply ?? extractGstStateCode(vendor.gstNumber) ?? undefined;

    const lineItems = await validateAndApplyProductSnapshots(
      dto.lineItems,
      "po",
    );

    const totals = computePoTotals(lineItems, {
      companyGstState,
      vendorGstNumber: vendor.gstNumber,
      placeOfSupply,
    });

    const addresses = await deliveryAddressFromBranch(branchId, dto);

    const po = await prisma.$transaction(async (tx) => {
      const poNo = await generatePurchaseOrderNo(tx);
      return tx.purchaseOrder.create({
        data: {
          poNo,
          branchId,
          vendorId: vendor.id,
          status: PurchaseOrderStatus.DRAFT,
          issueDate: dto.issueDate,
          validUntil: dto.validUntil,
          placeOfSupply: dto.placeOfSupply ?? totals.placeOfSupply,
          isInterState: totals.isInterState,
          terms: dto.terms ?? settings.defaultTerms ?? null,
          notes: dto.notes ?? null,
          ...addresses,
          subtotal: totals.subtotal,
          discountTotal: totals.discountTotal,
          cgstAmount: totals.cgstAmount,
          sgstAmount: totals.sgstAmount,
          igstAmount: totals.igstAmount,
          taxTotal: totals.taxTotal,
          grandTotal: totals.grandTotal,
          ...purchaseOrderCreatorFields(actor),
          lineItems: { create: totals.lineItems.map(lineItemCreateData) },
        },
        include: purchaseOrderInclude,
      });
    });

    const actorType = resolveActorType(actor);
    void AuditService.log({
      action: AuditAction.PURCHASE_ORDER_CREATED,
      entityType: "PurchaseOrder",
      entityId: po.id,
      actorName: actor.name,
      actorType,
      ...auditPerformerFields(actor, actorType),
      detail: { poNo: po.poNo, vendorId: po.vendorId, branchId },
    }).catch((err) => console.error("[audit] PURCHASE_ORDER_CREATED failed:", err));

    return mapPurchaseOrder(po);
  }

  async update(
    id: string,
    dto: UpdatePurchaseOrderDtoType,
    actor: JWTPayload,
  ): Promise<IPurchaseOrder> {
    const existing = await this.ensureExists(id, actor);
    assertPurchaseOrderEditable(existing.status);

    if (dto.status !== undefined) {
      assertEditStatusTransition(existing.status, dto.status);
    }
    if (dto.branchId) {
      await assertUserCanAccessBranch(actor, dto.branchId);
    }

    const vendorId = dto.vendorId ?? existing.vendorId;
    const vendor = await this.resolveVendor(vendorId);

    const issueDate = dto.issueDate ?? existing.issueDate;
    const validUntil = dto.validUntil ?? existing.validUntil;
    if (validUntil < issueDate) {
      throw new AppError("Valid until must be on or after issue date", 400);
    }

    const companyGstState = await quotationSettingsService.resolveCompanyGstState();
    const placeOfSupply =
      dto.placeOfSupply !== undefined ? dto.placeOfSupply : existing.placeOfSupply;

    let totalsUpdate: QuotationTotals | null = null;
    if (dto.lineItems?.length) {
      const lineItems = await validateAndApplyProductSnapshots(
        dto.lineItems,
        "po",
      );
      totalsUpdate = computePoTotals(lineItems, {
        companyGstState,
        vendorGstNumber: vendor.gstNumber,
        placeOfSupply,
      });
    } else if (dto.vendorId || dto.placeOfSupply !== undefined) {
      totalsUpdate = computePoTotals(
        existing.lineItems.map((l) => ({
          sortOrder: l.sortOrder,
          lineType: l.lineType,
          productId: l.productId,
          description: l.description,
          sku: l.sku,
          uom: l.uom,
          hsnSac: l.hsnSac,
          quantity: l.quantity,
          unitPrice: l.unitPrice,
          discountPercent: l.discountPercent,
          gstRate: l.gstRate,
        })),
        { companyGstState, vendorGstNumber: vendor.gstNumber, placeOfSupply },
      );
    }

    const branchId = dto.branchId ?? existing.branchId;
    const branchChanged = Boolean(dto.branchId && dto.branchId !== existing.branchId);
    const addresses = branchChanged
      ? await deliveryAddressFromBranch(branchId, dto)
      : resolveCompanyAddress(
          {
            billingCompanyName: dto.billingCompanyName ?? existing.billingCompanyName,
            billingContactName: dto.billingContactName ?? existing.billingContactName,
            billingPhone: dto.billingPhone ?? existing.billingPhone,
            billingAddress: dto.billingAddress ?? existing.billingAddress,
            billingCity: dto.billingCity ?? existing.billingCity,
            billingState: dto.billingState ?? existing.billingState,
            billingPincode: dto.billingPincode ?? existing.billingPincode,
            billingGstNumber: dto.billingGstNumber ?? existing.billingGstNumber,
          },
          existing.billingCompanyName,
        );

    const replaceLines = Boolean(dto.lineItems?.length);

    await prisma.$transaction(async (tx) => {
      if (replaceLines) {
        await tx.purchaseOrderLineItem.deleteMany({ where: { purchaseOrderId: id } });
      }

      await tx.purchaseOrder.update({
        where: { id },
        data: {
          ...(dto.vendorId && { vendorId: dto.vendorId }),
          ...(dto.branchId && { branchId: dto.branchId }),
          ...(dto.status && { status: dto.status }),
          ...(dto.issueDate && { issueDate: dto.issueDate }),
          ...(dto.validUntil && { validUntil: dto.validUntil }),
          ...(dto.terms !== undefined && { terms: dto.terms }),
          ...(dto.notes !== undefined && { notes: dto.notes }),
          ...addresses,
          ...(totalsUpdate
            ? {
                placeOfSupply: dto.placeOfSupply ?? totalsUpdate.placeOfSupply ?? existing.placeOfSupply,
                isInterState: totalsUpdate.isInterState,
                subtotal: totalsUpdate.subtotal,
                discountTotal: totalsUpdate.discountTotal,
                cgstAmount: totalsUpdate.cgstAmount,
                sgstAmount: totalsUpdate.sgstAmount,
                igstAmount: totalsUpdate.igstAmount,
                taxTotal: totalsUpdate.taxTotal,
                grandTotal: totalsUpdate.grandTotal,
                ...(replaceLines
                  ? { lineItems: { create: totalsUpdate.lineItems.map(lineItemCreateData) } }
                  : {}),
              }
            : dto.placeOfSupply !== undefined
              ? { placeOfSupply: dto.placeOfSupply }
              : {}),
        } as Prisma.PurchaseOrderUncheckedUpdateInput,
      });

      if (totalsUpdate && !replaceLines) {
        for (let idx = 0; idx < totalsUpdate.lineItems.length; idx++) {
          const existingLine = existing.lineItems[idx];
          const line = totalsUpdate.lineItems[idx];
          if (!existingLine || !line) continue;
          await tx.purchaseOrderLineItem.update({
            where: { id: existingLine.id },
            data: {
              taxableAmount: line.taxableAmount,
              cgst: line.cgst,
              sgst: line.sgst,
              igst: line.igst,
              lineTotal: line.lineTotal,
            },
          });
        }
      }
    });

    void AuditService.log({
      action: AuditAction.PURCHASE_ORDER_UPDATED,
      entityType: "PurchaseOrder",
      entityId: id,
      actorName: actor.name,
      actorType: resolveActorType(actor),
      ...auditPerformerFields(actor, resolveActorType(actor)),
      detail: { changes: Object.keys(dto), poNo: existing.poNo },
    }).catch((err) => console.error("[audit] PURCHASE_ORDER_UPDATED failed:", err));

    return this.getById(id, actor);
  }

  async softDelete(id: string, actor: JWTPayload): Promise<IPurchaseOrder> {
    const existing = await this.ensureExists(id, actor);
    assertPurchaseOrderDeletable(existing.status);

    await prisma.purchaseOrder.update({
      where: { id },
      data: { isDeleted: true, deletedAt: new Date() },
    });

    void AuditService.log({
      action: AuditAction.PURCHASE_ORDER_DELETED,
      entityType: "PurchaseOrder",
      entityId: id,
      actorName: actor.name,
      actorType: resolveActorType(actor),
      ...auditPerformerFields(actor, resolveActorType(actor)),
      detail: { poNo: existing.poNo },
    }).catch((err) => console.error("[audit] PURCHASE_ORDER_DELETED failed:", err));

    return existing;
  }

  private async transitionStatus(
    id: string,
    actor: JWTPayload,
    fromStatus: PurchaseOrderStatus,
    nextStatus: PurchaseOrderStatus,
    auditAction: AuditAction,
    notes?: string | null,
  ): Promise<IPurchaseOrder> {
    const existing = await this.ensureExists(id, actor);
    if (!existing.lineItems.length) {
      throw new AppError("Add at least one line item before this action", 400);
    }
    if (existing.status !== fromStatus) {
      throw new AppError(
        `Cannot transition purchase order from ${existing.status.toLowerCase()}`,
        400,
      );
    }

    const result = await prisma.purchaseOrder.updateMany({
      where: { id, status: fromStatus, isDeleted: false },
      data: {
        status: nextStatus,
        ...(nextStatus === PurchaseOrderStatus.ACCEPTED
          ? { approvedByUserId: actor.id, approvedAt: new Date() }
          : {}),
      },
    });
    if (result.count !== 1) {
      throw new AppError(
        "Purchase order status changed concurrently; refresh and try again",
        409,
      );
    }

    const po = await this.getById(id, actor);
    void AuditService.log({
      action: auditAction,
      entityType: "PurchaseOrder",
      entityId: id,
      actorName: actor.name,
      actorType: resolveActorType(actor),
      ...auditPerformerFields(actor, resolveActorType(actor)),
      detail: { poNo: existing.poNo, from: fromStatus, to: nextStatus, notes: notes ?? null },
    }).catch((err) => console.error(`[audit] ${auditAction} failed:`, err));

    return po;
  }

  async submit(
    id: string,
    actor: JWTPayload,
    dto?: PurchaseOrderTransitionDtoType,
  ): Promise<IPurchaseOrder> {
    const existing = await this.ensureExists(id, actor);
    const next = assertSubmitTransition(existing.status);
    return this.transitionStatus(
      id,
      actor,
      existing.status,
      next,
      AuditAction.PURCHASE_ORDER_SUBMITTED,
      dto?.notes,
    );
  }

  async approve(
    id: string,
    actor: JWTPayload,
    dto?: PurchaseOrderTransitionDtoType,
  ): Promise<IPurchaseOrder> {
    const existing = await this.ensureExists(id, actor);
    const next = assertApproveTransition(existing.status);
    return this.transitionStatus(
      id,
      actor,
      existing.status,
      next,
      AuditAction.PURCHASE_ORDER_APPROVED,
      dto?.notes,
    );
  }

  async reject(
    id: string,
    actor: JWTPayload,
    dto?: PurchaseOrderTransitionDtoType,
  ): Promise<IPurchaseOrder> {
    const existing = await this.ensureExists(id, actor);
    const next = assertRejectTransition(existing.status);
    return this.transitionStatus(
      id,
      actor,
      existing.status,
      next,
      AuditAction.PURCHASE_ORDER_REJECTED,
      dto?.notes,
    );
  }

  async createFromQuotation(
    dto: CreateFromQuotationDtoType,
    actor: JWTPayload,
  ): Promise<IPurchaseOrder> {
    const quotation = await prisma.quotation.findFirst({
      where: { id: dto.quotationId, isDeleted: false },
      include: {
        lineItems: { orderBy: { sortOrder: "asc" } },
        customer: {
          select: {
            companyName: true,
            pocName: true,
            pocPhone: true,
            address: true,
            city: true,
            gstNumber: true,
          },
        },
      },
    });
    if (!quotation) throw new AppError("Quotation not found", 404);
    if (
      quotation.status !== QuotationStatus.SENT &&
      quotation.status !== QuotationStatus.ACCEPTED
    ) {
      throw new AppError(
        "Only sent or accepted quotations can be converted to a purchase order",
        400,
      );
    }

    await assertUserCanAccessBranch(actor, quotation.branchId);

    const productLines = quotation.lineItems.filter((l) => l.lineType === "PRODUCT");
    if (!productLines.length) {
      throw new AppError("Quotation has no product line items to copy", 400);
    }

    const vendor = await this.resolveVendor(dto.vendorId);

    let branchId = quotation.branchId;
    if (dto.branchId) {
      await assertUserCanAccessBranch(actor, dto.branchId);
      branchId = dto.branchId;
    }

    const issueDate = new Date();
    const validUntil = new Date(issueDate);
    validUntil.setDate(validUntil.getDate() + 30);

    const companyGstState = await quotationSettingsService.resolveCompanyGstState();
    const settings = await quotationSettingsService.getOrCreate();
    const vendorPlaceOfSupply = extractGstStateCode(vendor.gstNumber) ?? null;

    const totals = computePoTotals(
      productLines.map((l) => ({
        sortOrder: l.sortOrder,
        lineType: "PRODUCT" as const,
        productId: l.productId,
        description: l.description,
        sku: l.sku?.trim() || null,
        uom: l.uom,
        hsnSac: l.hsnSac?.trim() || null,
        quantity: Number(l.quantity),
        unitPrice: Number(l.unitPrice),
        discountPercent: Number(l.discountPercent),
        gstRate: Number(l.gstRate),
      })),
      { companyGstState, vendorGstNumber: vendor.gstNumber, placeOfSupply: vendorPlaceOfSupply },
    );

    const companyAddress = await deliveryAddressFromBranch(branchId, {});

    const po = await prisma.$transaction(async (tx) => {
      const existingPo = await tx.purchaseOrder.findFirst({
        where: { sourceQuotationId: quotation.id, isDeleted: false },
        select: { id: true, poNo: true },
      });
      if (existingPo) {
        throw new AppError(
          `Quotation already converted to purchase order ${existingPo.poNo}`,
          409,
        );
      }

      const poNo = await generatePurchaseOrderNo(tx);

      const created = await tx.purchaseOrder.create({
        data: {
          poNo,
          branchId,
          vendorId: vendor.id,
          sourceQuotationId: quotation.id,
          status: PurchaseOrderStatus.DRAFT,
          issueDate,
          validUntil,
          placeOfSupply: vendorPlaceOfSupply ?? totals.placeOfSupply,
          isInterState: totals.isInterState,
          terms: settings.defaultTerms ?? null,
          notes: quotation.customer?.companyName
            ? `Converted from quotation ${quotation.quoteNo} (${quotation.customer.companyName})`
            : `Converted from quotation ${quotation.quoteNo}`,
          ...companyAddress,
          subtotal: totals.subtotal,
          discountTotal: totals.discountTotal,
          cgstAmount: totals.cgstAmount,
          sgstAmount: totals.sgstAmount,
          igstAmount: totals.igstAmount,
          taxTotal: totals.taxTotal,
          grandTotal: totals.grandTotal,
          ...purchaseOrderCreatorFields(actor),
          lineItems: { create: totals.lineItems.map(lineItemCreateData) },
        },
        include: purchaseOrderInclude,
      });

      const converted = await tx.quotation.updateMany({
        where: {
          id: quotation.id,
          status: {
            in: [QuotationStatus.SENT, QuotationStatus.ACCEPTED],
          },
          isDeleted: false,
        },
        data: { status: QuotationStatus.CONVERTED },
      });
      if (converted.count !== 1) {
        throw new AppError(
          "Quotation status changed concurrently; refresh and try again",
          409,
        );
      }

      return created;
    });

    const actorType = resolveActorType(actor);
    void AuditService.log({
      action: AuditAction.PURCHASE_ORDER_CREATED,
      entityType: "PurchaseOrder",
      entityId: po.id,
      actorName: actor.name,
      actorType,
      ...auditPerformerFields(actor, actorType),
      detail: {
        poNo: po.poNo,
        vendorId: po.vendorId,
        sourceQuotationId: quotation.id,
        quoteNo: quotation.quoteNo,
      },
    }).catch((err) => console.error("[audit] PURCHASE_ORDER_CREATED failed:", err));

    void AuditService.log({
      action: AuditAction.QUOTATION_CONVERTED,
      entityType: "Quotation",
      entityId: quotation.id,
      actorName: actor.name,
      actorType,
      ...auditPerformerFields(actor, actorType),
      detail: { quoteNo: quotation.quoteNo, purchaseOrderId: po.id, poNo: po.poNo },
    }).catch((err) => console.error("[audit] QUOTATION_CONVERTED failed:", err));

    return mapPurchaseOrder(po);
  }

  async getExportContext(
    id: string,
    actor: JWTPayload,
  ): Promise<PurchaseOrderExportContext> {
    const po = await this.getById(id, actor);
    const settings = await quotationSettingsService.getOrCreate();
    const vendor = po.vendor;
    if (!vendor) throw new AppError("Vendor not found on purchase order", 404);

    return {
      po: {
        id: po.id,
        poNo: po.poNo,
        status: po.status,
        issueDate: po.issueDate,
        validUntil: po.validUntil,
        placeOfSupply: po.placeOfSupply,
        isInterState: po.isInterState,
        terms: po.terms,
        notes: po.notes,
        subtotal: Number(po.subtotal),
        discountTotal: Number(po.discountTotal),
        cgstAmount: Number(po.cgstAmount),
        sgstAmount: Number(po.sgstAmount),
        igstAmount: Number(po.igstAmount),
        taxTotal: Number(po.taxTotal),
        grandTotal: Number(po.grandTotal),
        billingCompanyName: po.billingCompanyName,
        billingContactName: po.billingContactName,
        billingPhone: po.billingPhone,
        billingAddress: po.billingAddress,
        billingCity: po.billingCity,
        billingState: po.billingState,
        billingPincode: po.billingPincode,
        billingGstNumber: po.billingGstNumber,
        shippingSameAsBilling: po.shippingSameAsBilling,
        shippingCompanyName: po.shippingCompanyName,
        shippingContactName: po.shippingContactName,
        shippingPhone: po.shippingPhone,
        shippingAddress: po.shippingAddress,
        shippingCity: po.shippingCity,
        shippingState: po.shippingState,
        shippingPincode: po.shippingPincode,
        shippingGstNumber: po.shippingGstNumber,
        vendor: {
          name: vendor.name,
          vendorCode: vendor.code ?? null,
          city: vendor.city ?? null,
          state: vendor.state ?? null,
          pincode: vendor.pincode ?? null,
          contactPhone: vendor.phone ?? null,
          primaryEmail: vendor.email ?? null,
          gstNumber: vendor.gstNumber ?? null,
          address: vendor.address ?? null,
          contactName: vendor.contactName ?? null,
        },
        branch: po.branch ?? null,
        sourceQuotation: po.sourceQuotation
          ? {
              id: po.sourceQuotation.id,
              quoteNo: po.sourceQuotation.quoteNo,
            }
          : null,
        lineItems: po.lineItems.map((item) => ({
          id: item.id,
          sortOrder: item.sortOrder,
          lineType: item.lineType,
          description: item.description,
          sku: item.sku ?? null,
          uom: item.uom ?? null,
          hsnSac: item.hsnSac ?? null,
          quantity: Number(item.quantity),
          unitPrice: Number(item.unitPrice),
          discountPercent: Number(item.discountPercent),
          taxableAmount: Number(item.taxableAmount),
          gstRate: Number(item.gstRate),
          cgst: Number(item.cgst),
          sgst: Number(item.sgst),
          igst: Number(item.igst),
          lineTotal: Number(item.lineTotal),
        })),
      },
      organization: {
        name: settings.companyName?.trim() || "Racca Infotech",
        logoUrl: settings.logoPath,
        gstState: settings.companyGstState,
        settings: {
          ...settingsToOrgRecord(settings),
          quotationSignatoryName: settings.signatoryName ?? "",
          quotationSignatoryTitle: settings.signatoryTitle ?? "",
          quotationContactPhone: settings.companyPhone ?? "",
          quotationContactEmail: settings.companyEmail ?? "",
          purchaseOrderDefaultTerms: settings.defaultTerms ?? "",
        },
      },
    };
  }

  async exportPdf(
    id: string,
    actor: JWTPayload,
  ): Promise<{ buffer: Buffer; filename: string }> {
    const context = await this.getExportContext(id, actor);
    const buffer = await generatePurchaseOrderPdf(context);
    const filename = purchaseOrderPdfFilename(
      context.po.vendor.name,
      context.po.issueDate,
    );
    return { buffer, filename };
  }

  /**
   * Receive goods against an ACCEPTED (or SENT) PO.
   * Idempotent: sets receivedAt once; rejects further receives.
   */
  async receive(
    id: string,
    dto: ReceivePurchaseOrderDtoType,
    actor: JWTPayload,
  ): Promise<{
    purchaseOrder: IPurchaseOrder;
    received: Array<{
      sku: string | null;
      productId: string;
      quantity: number;
      balanceAfter: number;
    }>;
    skipped: Array<{ sku: string | null; reason: string }>;
  }> {
    const existing = await this.ensureExists(id, actor);

    if (existing.receivedAt) {
      throw new AppError(
        "This purchase order has already been received into inventory",
        400,
      );
    }

    if (
      existing.status !== PurchaseOrderStatus.ACCEPTED &&
      existing.status !== PurchaseOrderStatus.SENT
    ) {
      throw new AppError(
        "Only accepted or sent purchase orders can be received",
        400,
      );
    }

    // Defense in depth: prior PO_RECEIVE movements for this PO
    const priorReceive = await prisma.inventoryMovement.findFirst({
      where: {
        referenceType: "PurchaseOrder",
        referenceId: existing.id,
        type: InventoryMovementType.PO_RECEIVE,
      },
      select: { id: true },
    });
    if (priorReceive) {
      throw new AppError(
        "This purchase order has already been received into inventory",
        400,
      );
    }

    type ReceiveLine = {
      quantity: number;
      productId?: string | null;
      sku?: string | null;
    };
    const toReceive: ReceiveLine[] = [];

    if (dto.lines?.length) {
      for (const line of dto.lines) {
        let productId: string | null = null;
        let sku = line.sku?.trim() || null;
        if (line.lineItemId) {
          const poLine = existing.lineItems.find((l) => l.id === line.lineItemId);
          productId = poLine?.productId ?? null;
          if (!sku) {
            sku = poLine?.sku?.trim() || poLine?.hsnSac?.trim() || null;
          }
        }
        if (!productId && !sku) {
          throw new AppError(
            "Each receive line needs a product link or SKU (or a lineItemId with product/SKU)",
            400,
          );
        }
        toReceive.push({ productId, sku, quantity: line.quantity });
      }
    } else {
      for (const line of existing.lineItems) {
        const sku = line.sku?.trim() || line.hsnSac?.trim() || null;
        if (!line.productId && !sku) continue;
        toReceive.push({
          productId: line.productId,
          sku,
          quantity: line.quantity,
        });
      }
    }

    if (!toReceive.length) {
      throw new AppError(
        "No receivable lines with a linked product or SKU found on this purchase order",
        400,
      );
    }

    const received: Array<{
      sku: string | null;
      productId: string;
      quantity: number;
      balanceAfter: number;
    }> = [];
    const skipped: Array<{ sku: string | null; reason: string }> = [];

    await prisma.$transaction(async (tx) => {
      const now = new Date();
      // Claim receive slot atomically — concurrent receives get 0 rows.
      const claimed = await tx.purchaseOrder.updateMany({
        where: { id, receivedAt: null, isDeleted: false },
        data: {
          receivedAt: now,
          ...(existing.status === PurchaseOrderStatus.SENT
            ? {
                status: PurchaseOrderStatus.ACCEPTED,
                approvedByUserId: actor.id,
                approvedAt: now,
              }
            : {}),
        },
      });
      if (claimed.count !== 1) {
        throw new AppError(
          "This purchase order has already been received into inventory",
          400,
        );
      }

      for (const line of toReceive) {
        let item: {
          id: string;
          sku: string | null;
          trackInventory: boolean;
        } | null = null;

        if (line.productId) {
          item = await tx.product.findFirst({
            where: { id: line.productId, deletedAt: null, isActive: true },
            select: { id: true, sku: true, trackInventory: true },
          });
          if (item && !item.trackInventory) {
            skipped.push({
              sku: item.sku,
              reason: "Product does not track inventory",
            });
            continue;
          }
        }

        if (!item && line.sku) {
          item = await tx.product.findFirst({
            where: { sku: line.sku, deletedAt: null },
            select: { id: true, sku: true, trackInventory: true },
          });
          if (item && !item.trackInventory) {
            skipped.push({
              sku: item.sku,
              reason: "Product does not track inventory",
            });
            continue;
          }
        }

        if (!item) {
          skipped.push({
            sku: line.sku ?? null,
            reason: line.productId
              ? "Linked product not found"
              : "No inventory item matched this SKU",
          });
          continue;
        }

        const stock = await inventoryRepository.incrementBranchStock(
          item.id,
          existing.branchId,
          line.quantity,
          tx,
        );
        const balanceAfter = Number(stock.quantity);
        await inventoryRepository.createMovement(
          {
            productId: item.id,
            branchId: existing.branchId,
            type: InventoryMovementType.PO_RECEIVE,
            quantity: line.quantity,
            balanceAfter,
            reason: dto.notes ?? `PO receive ${existing.poNo}`,
            referenceType: "PurchaseOrder",
            referenceId: existing.id,
            createdByUserId:
              actor.role === "TECHNICIAN" ? null : actor.id,
          },
          tx,
        );
        received.push({
          sku: item.sku,
          productId: item.id,
          quantity: line.quantity,
          balanceAfter,
        });
      }

      if (!received.length) {
        throw new AppError(
          "No inventory items matched PO line SKUs; nothing received",
          400,
        );
      }
    });

    void AuditService.log({
      action: AuditAction.PURCHASE_ORDER_RECEIVED,
      entityType: "PurchaseOrder",
      entityId: id,
      actorName: actor.name,
      actorType: resolveActorType(actor),
      ...auditPerformerFields(actor, resolveActorType(actor)),
      detail: {
        poNo: existing.poNo,
        receivedCount: received.length,
        skippedCount: skipped.length,
        notes: dto.notes ?? null,
      },
    }).catch((err) =>
      console.error("[audit] PURCHASE_ORDER_RECEIVED failed:", err),
    );

    return {
      purchaseOrder: await this.getById(id, actor),
      received,
      skipped,
    };
  }
}

export default new PurchaseOrderService();
