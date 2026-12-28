// src/modules/purchase-orders/service.mts

import {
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
import { resolvePurchaseOrderSignOff } from "./signoff.mts";
import { resolvePurchaseOrderTermsCategoryUpdate } from "./pdf/terms.mts";
import AuditService, {
  auditPerformerFields,
} from "@/utils/audit.service.mts";
import {
  dualCreatorFields,
  resolveActorType,
  userOnlyCreatorId,
} from "@/utils/actor-creator.mts";
import { generatePurchaseOrderNo } from "@/utils/generateEntityNo.mts";
import {
  extractGstStateCode,
  type QuotationTotals,
} from "../quotations/gst.mts";
import { resolveQuotationGstRegistration } from "../quotations/gst-registration.mts";
import {
  computePurchaseOrderTotals,
  type PurchaseOrderLineInput,
} from "./totals.mts";
import {
  resolveBranchChangedPurchaseOrderAddress,
  resolvePurchaseOrderAddress,
  resolvePurchaseOrderAddressFromProfile,
  type PurchaseOrderAddressProfile,
} from "./address.mts";
import { shouldRefreshPurchaseOrderSellerSnapshot } from "./snapshot-policy.mts";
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

type PurchaseOrderCompanyProfile = PurchaseOrderAddressProfile & {
  companyGstState: string | null;
};

const VENDOR_GSTIN_PATTERN =
  /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;

function companyProfileSnapshot(
  profile: PurchaseOrderCompanyProfile,
): Pick<
  IPurchaseOrder,
  | "sellerCompanyName"
  | "sellerAddress"
  | "sellerCity"
  | "sellerState"
  | "sellerPincode"
  | "sellerGstin"
> {
  return {
    sellerCompanyName: profile.sellerCompanyName,
    sellerAddress: profile.sellerAddress,
    sellerCity: profile.sellerCity,
    sellerState: profile.sellerState,
    sellerPincode: profile.sellerPincode,
    sellerGstin: profile.sellerGstin,
  };
}

async function resolvePurchaseOrderCompanyProfile(
  branchId: string,
  gstEnabled: boolean,
  gstinOverride?: string | null,
): Promise<PurchaseOrderCompanyProfile> {
  const [branch, settings] = await Promise.all([
    prisma.branch.findUnique({
      where: { id: branchId },
      select: {
        name: true,
        city: true,
        state: true,
        pincode: true,
        address: true,
        phone: true,
        gstin: true,
      },
    }),
    quotationSettingsService.getOrCreate(),
  ]);

  if (!branch) throw new AppError("Selected branch was not found", 404);

  const configuredGstState =
    settings.companyGstState?.trim() ||
    (await quotationSettingsService.resolveCompanyGstState());
  const effectiveSettings = {
    ...settings,
    companyGstState: configuredGstState,
  };
  const requestedGstin = gstinOverride?.trim() || branch.gstin?.trim() || null;
  const registration = gstEnabled
    ? resolveQuotationGstRegistration(
        { gstin: requestedGstin, state: branch.state },
        effectiveSettings,
      )
    : null;
  const sellerGstin =
    registration?.companyGstin ??
    requestedGstin?.toUpperCase() ??
    settings.companyGstin?.trim().toUpperCase() ??
    null;
  const sellerGstState =
    registration?.companyGstState ??
    extractGstStateCode(sellerGstin) ??
    configuredGstState ??
    null;
  const sellerState =
    branch.state?.trim() ||
    (sellerGstState ? resolveCompanyStateFromGstCode(sellerGstState) : null) ||
    settings.companyState ||
    null;

  const profile: PurchaseOrderCompanyProfile = {
    sellerCompanyName: settings.companyName?.trim() || branch.name,
    sellerAddress: branch.address,
    sellerCity: branch.city,
    sellerState,
    sellerPincode: branch.pincode,
    sellerGstin,
    companyGstState: registration?.companyGstState ?? sellerGstState,
    branchPhone: branch.phone,
  };
  return profile;
}

async function resolvePurchaseOrderCompanyProfileFromSnapshot(
  po: IPurchaseOrder,
  gstEnabled: boolean,
): Promise<PurchaseOrderCompanyProfile> {
  const settings = await quotationSettingsService.getOrCreate();
  const configuredGstState =
    settings.companyGstState?.trim() ||
    (await quotationSettingsService.resolveCompanyGstState());
  const effectiveSettings = { ...settings, companyGstState: configuredGstState };
  const sellerGstin =
    po.sellerGstin?.trim().toUpperCase() ||
    po.branch?.gstin?.trim().toUpperCase() ||
    settings.companyGstin?.trim().toUpperCase() ||
    null;
  const sellerState =
    po.sellerState?.trim() ||
    po.branch?.state?.trim() ||
    settings.companyState ||
    null;
  const registration = gstEnabled
    ? resolveQuotationGstRegistration(
        { gstin: sellerGstin, state: sellerState },
        effectiveSettings,
      )
    : null;
  const sellerGstState =
    registration?.companyGstState ??
    extractGstStateCode(sellerGstin) ??
    configuredGstState ??
    null;

  return {
    sellerCompanyName:
      po.sellerCompanyName?.trim() || settings.companyName || po.branch?.name || null,
    sellerAddress: po.sellerAddress ?? po.branch?.address ?? settings.companyAddress,
    sellerCity: po.sellerCity ?? po.branch?.city ?? settings.companyCity,
    sellerState:
      sellerState ||
      (sellerGstState ? resolveCompanyStateFromGstCode(sellerGstState) : null),
    sellerPincode:
      po.sellerPincode ?? po.branch?.pincode ?? settings.companyPincode,
    sellerGstin,
    companyGstState: registration?.companyGstState ?? sellerGstState,
    branchPhone: po.billingPhone ?? settings.companyPhone,
  };
}

function assertPoLineSkuHsn(
  enabled: boolean,
  lines: Array<{ sku?: string | null; hsnSac?: string | null }>,
) {
  if (!enabled) return;
  const index = lines.findIndex((line) => !(line.hsnSac?.trim() || line.sku?.trim()));
  if (index >= 0) {
    throw new AppError(
      `Line ${index + 1}: SKU / HSN is required when Show SKU / HSN is enabled`,
      400,
    );
  }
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

async function fetchActorSignOffContact(actor: JWTPayload): Promise<{
  phone: string | null;
  email: string | null;
  designation: string | null;
}> {
  if (actor.role === "TECHNICIAN") {
    const technician = await prisma.technician.findUnique({
      where: { id: actor.id },
      select: { phone: true, email: true },
    });
    return {
      phone: technician?.phone ?? null,
      email: technician?.email ?? null,
      designation: null,
    };
  }
  const user = await prisma.user.findUnique({
    where: { id: actor.id },
    select: { phone: true, email: true, designation: true },
  });
  return {
    phone: user?.phone ?? null,
    email: user?.email ?? null,
    designation: user?.designation ?? null,
  };
}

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
    duplicateSource?: { id: string; poNo: string },
  ): Promise<IPurchaseOrder> {
    const vendor = await this.resolveVendor(dto.vendorId);
    const branchId = await resolveCreateBranchId(actor, dto.branchId);

    const [settings, actorContact] = await Promise.all([
      quotationSettingsService.getOrCreate(),
      fetchActorSignOffContact(actor),
    ]);
    const fromSignOff = resolvePurchaseOrderSignOff({
      actor,
      settings,
      actorContact,
      input: {
        fromName: dto.fromName,
        fromTitle: dto.fromTitle,
        fromPhone: dto.fromPhone,
        fromEmail: dto.fromEmail,
      },
    });

    const gstEnabled = dto.gstEnabled !== false;
    const showDiscount = dto.showDiscount === true;
    const showSkuHsn = dto.showSkuHsn === true;
    assertPoLineSkuHsn(showSkuHsn, dto.lineItems);
    const companyProfile = await resolvePurchaseOrderCompanyProfile(
      branchId,
      gstEnabled,
      dto.billingGstNumber,
    );
    const placeOfSupply =
      dto.placeOfSupply ?? extractGstStateCode(vendor.gstNumber) ?? undefined;

    const lineItems = await validateAndApplyProductSnapshots(
      dto.lineItems,
      "po",
    );

    const totals = computePurchaseOrderTotals(lineItems as PurchaseOrderLineInput[], {
      companyGstState: companyProfile.companyGstState,
      vendorGstNumber: vendor.gstNumber,
      placeOfSupply,
      gstEnabled,
      showDiscount,
    });

    const addresses = resolvePurchaseOrderAddressFromProfile(
      companyProfile,
      dto,
    );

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
          gstEnabled,
          showSkuHsn,
          showDiscount,
          ...companyProfileSnapshot(companyProfile),
          termsCategory: dto.termsCategory ?? "GENERAL",
          terms: dto.terms !== undefined ? dto.terms : (settings.poDefaultTerms ?? null),
          notes: dto.notes ?? null,
          ...fromSignOff,
          ...addresses,
          subtotal: totals.subtotal,
          discountTotal: totals.discountTotal,
          cgstAmount: totals.cgstAmount,
          sgstAmount: totals.sgstAmount,
          igstAmount: totals.igstAmount,
          taxTotal: totals.taxTotal,
          grandTotal: totals.grandTotal,
          ...dualCreatorFields(actor),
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
      detail: {
        poNo: po.poNo,
        vendorId: po.vendorId,
        branchId,
        ...(duplicateSource
          ? {
              duplicatedFromPurchaseOrderId: duplicateSource.id,
              sourcePoNo: duplicateSource.poNo,
            }
          : {}),
      },
    }).catch((err) => console.error("[audit] PURCHASE_ORDER_CREATED failed:", err));

    return mapPurchaseOrder(po);
  }

  async duplicate(id: string, actor: JWTPayload): Promise<IPurchaseOrder> {
    const source = await this.ensureExists(id, actor);
    if (!source.lineItems.length) {
      throw new AppError("Purchase order has no line items to duplicate", 400);
    }

    const issueDate = new Date();
    issueDate.setHours(0, 0, 0, 0);
    const validUntil = new Date(issueDate);
    validUntil.setDate(validUntil.getDate() + 15);

    const productIds = [
      ...new Set(
        source.lineItems
          .map((line) => line.productId)
          .filter((productId): productId is string => Boolean(productId)),
      ),
    ];
    const activeProducts = productIds.length
      ? await prisma.product.findMany({
          where: { id: { in: productIds }, isActive: true },
          select: { id: true },
        })
      : [];
    const activeProductIds = new Set(activeProducts.map(({ id: productId }) => productId));
    const duplicateTerms =
      source.termsCategory === null && !source.terms?.trim()
        ? (await quotationSettingsService.getOrCreate()).defaultTerms?.trim() || null
        : source.terms;

    const duplicate = await this.create(
      {
        vendorId: source.vendorId,
        branchId: source.branchId,
        issueDate,
        validUntil,
        gstEnabled: source.gstEnabled,
        showSkuHsn: source.showSkuHsn,
        showDiscount: source.showDiscount,
        placeOfSupply: source.placeOfSupply,
        termsCategory:
          (source.termsCategory as CreatePurchaseOrderDtoType["termsCategory"]) ??
          null,
        terms: duplicateTerms,
        notes: source.notes,
        fromName: source.fromName,
        fromTitle: source.fromTitle,
        fromPhone: source.fromPhone,
        fromEmail: source.fromEmail,
        billingCompanyName: source.billingCompanyName,
        billingContactName: source.billingContactName,
        billingPhone: source.billingPhone,
        billingAddress: source.billingAddress,
        billingCity: source.billingCity,
        billingState: source.billingState,
        billingPincode: source.billingPincode,
        billingGstNumber: source.sellerGstin ?? source.billingGstNumber,
        shippingSameAsBilling: source.shippingSameAsBilling,
        shippingCompanyName: source.shippingCompanyName,
        shippingAddress: source.shippingAddress,
        shippingCity: source.shippingCity,
        shippingState: source.shippingState,
        shippingPincode: source.shippingPincode,
        lineItems: source.lineItems.map((line) => ({
          sortOrder: line.sortOrder,
          lineType: line.lineType,
          productId:
            line.productId && activeProductIds.has(line.productId)
              ? line.productId
              : null,
          description: line.description,
          sku: line.sku,
          uom: line.uom,
          hsnSac: line.hsnSac,
          quantity: line.quantity,
          unitPrice: line.unitPrice,
          discountPercent: line.discountPercent,
          gstRate: line.gstRate,
        })),
      },
      actor,
      { id: source.id, poNo: source.poNo },
    );

    return duplicate;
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

    if (dto.showSkuHsn !== undefined || dto.lineItems !== undefined) {
      assertPoLineSkuHsn(
        dto.showSkuHsn ?? existing.showSkuHsn,
        dto.lineItems ?? existing.lineItems,
      );
    }

    const branchId = dto.branchId ?? existing.branchId;
    const branchChanged = branchId !== existing.branchId;
    const placeOfSupply =
      dto.placeOfSupply !== undefined ? dto.placeOfSupply : existing.placeOfSupply;
    const gstEnabled = dto.gstEnabled ?? existing.gstEnabled;
    const showDiscount = dto.showDiscount ?? existing.showDiscount;
    const requestedGstin = dto.billingGstNumber?.trim().toUpperCase() || null;
    const registrationChanged =
      dto.billingGstNumber !== undefined &&
      requestedGstin !== (existing.sellerGstin?.trim().toUpperCase() || null);
    const companySnapshotChanged = shouldRefreshPurchaseOrderSellerSnapshot(
      existing,
      { branchChanged, registrationChanged, gstEnabled },
    );
    const companyProfile = companySnapshotChanged
      ? await resolvePurchaseOrderCompanyProfile(
          branchId,
          gstEnabled,
          dto.billingGstNumber,
        )
      : await resolvePurchaseOrderCompanyProfileFromSnapshot(existing, gstEnabled);

    let totalsUpdate: QuotationTotals | null = null;
    if (
      dto.lineItems?.length ||
      dto.vendorId ||
      branchChanged ||
      registrationChanged ||
      dto.placeOfSupply !== undefined ||
      dto.gstEnabled !== undefined ||
      dto.showDiscount !== undefined
    ) {
      const lineItems = await validateAndApplyProductSnapshots(
        dto.lineItems ?? existing.lineItems.map((line) => ({
          sortOrder: line.sortOrder,
          lineType: line.lineType,
          productId: line.productId,
          description: line.description,
          sku: line.sku,
          uom: line.uom,
          hsnSac: line.hsnSac,
          quantity: line.quantity,
          unitPrice: line.unitPrice,
          discountPercent: line.discountPercent,
          gstRate: line.gstRate,
        })),
        "po",
      );
      totalsUpdate = computePurchaseOrderTotals(lineItems as PurchaseOrderLineInput[], {
        companyGstState: companyProfile.companyGstState,
        vendorGstNumber: vendor.gstNumber,
        placeOfSupply,
        gstEnabled,
        showDiscount,
      });
    }

    const addresses = branchChanged
      ? resolveBranchChangedPurchaseOrderAddress(
          companyProfile,
          dto,
          existing,
        )
      : resolvePurchaseOrderAddress(
          {
            billingCompanyName: dto.billingCompanyName ?? existing.billingCompanyName,
            billingContactName: dto.billingContactName ?? existing.billingContactName,
            billingPhone: dto.billingPhone ?? existing.billingPhone,
            billingAddress: dto.billingAddress ?? existing.billingAddress,
            billingCity: dto.billingCity ?? existing.billingCity,
            billingState: dto.billingState ?? existing.billingState,
            billingPincode: dto.billingPincode ?? existing.billingPincode,
            billingGstNumber: companyProfile.sellerGstin,
            shippingSameAsBilling:
              dto.shippingSameAsBilling ?? existing.shippingSameAsBilling,
            shippingCompanyName:
              dto.shippingCompanyName ?? existing.shippingCompanyName,
            shippingAddress:
              dto.shippingAddress !== undefined
                ? dto.shippingAddress
                : existing.shippingAddress,
            shippingCity:
              dto.shippingCity !== undefined
                ? dto.shippingCity
                : existing.shippingCity,
            shippingState:
              dto.shippingState !== undefined
                ? dto.shippingState
                : existing.shippingState,
            shippingPincode:
              dto.shippingPincode !== undefined
                ? dto.shippingPincode
                : existing.shippingPincode,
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
          ...(dto.gstEnabled !== undefined && { gstEnabled }),
          ...(dto.showSkuHsn !== undefined && { showSkuHsn: dto.showSkuHsn }),
          ...(dto.showDiscount !== undefined && { showDiscount }),
          ...(companySnapshotChanged && companyProfileSnapshot(companyProfile)),
          ...(dto.status && { status: dto.status }),
          ...(dto.issueDate && { issueDate: dto.issueDate }),
          ...(dto.validUntil && { validUntil: dto.validUntil }),
          ...(dto.termsCategory !== undefined || dto.terms !== undefined
            ? {
                termsCategory: resolvePurchaseOrderTermsCategoryUpdate(
                  existing.termsCategory,
                  existing.terms,
                  dto.termsCategory,
                  dto.terms,
                ),
              }
            : {}),
          ...(dto.terms !== undefined && { terms: dto.terms }),
          ...(dto.notes !== undefined && { notes: dto.notes }),
          ...(dto.fromName !== undefined && { fromName: dto.fromName }),
          ...(dto.fromTitle !== undefined && { fromTitle: dto.fromTitle }),
          ...(dto.fromPhone !== undefined && { fromPhone: dto.fromPhone }),
          ...(dto.fromEmail !== undefined && { fromEmail: dto.fromEmail }),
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

    const [settings, actorContact] = await Promise.all([
      quotationSettingsService.getOrCreate(),
      fetchActorSignOffContact(actor),
    ]);
    const fromSignOff = resolvePurchaseOrderSignOff({
      actor,
      settings,
      actorContact,
    });
    const vendorPlaceOfSupply = extractGstStateCode(vendor.gstNumber) ?? null;
    const gstEnabled = quotation.gstEnabled !== false;
    const showDiscount = quotation.showDiscount === true;
    const showSkuHsn = quotation.showSkuHsn === true;
    assertPoLineSkuHsn(showSkuHsn, productLines);
    const companyProfile = await resolvePurchaseOrderCompanyProfile(
      branchId,
      gstEnabled,
      branchId === quotation.branchId ? quotation.companyGstin : undefined,
    );

    const totals = computePurchaseOrderTotals(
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
      {
        companyGstState: companyProfile.companyGstState,
        vendorGstNumber: vendor.gstNumber,
        placeOfSupply: vendorPlaceOfSupply,
        gstEnabled,
        showDiscount,
      },
    );

    const companyAddress = resolvePurchaseOrderAddressFromProfile(
      companyProfile,
      {},
    );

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
          gstEnabled,
          showSkuHsn,
          showDiscount,
          ...companyProfileSnapshot(companyProfile),
          termsCategory: "GENERAL",
          terms: settings.poDefaultTerms ?? null,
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
          ...dualCreatorFields(actor),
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
    const [settings, actorContact] = await Promise.all([
      quotationSettingsService.getOrCreate(),
      fetchActorSignOffContact(actor),
    ]);
    const vendor = po.vendor;
    if (!vendor) throw new AppError("Vendor not found on purchase order", 404);
    const fromSignOff = resolvePurchaseOrderSignOff({
      actor,
      settings,
      actorContact,
      input: {
        fromName: po.fromName,
        fromTitle: po.fromTitle,
        fromPhone: po.fromPhone,
        fromEmail: po.fromEmail,
      },
    });

    return {
      po: {
        id: po.id,
        poNo: po.poNo,
        status: po.status,
        issueDate: po.issueDate,
        validUntil: po.validUntil,
        placeOfSupply: po.placeOfSupply,
        isInterState: po.isInterState,
        gstEnabled: po.gstEnabled,
        showSkuHsn: po.showSkuHsn,
        showDiscount: po.showDiscount,
        sellerCompanyName: po.sellerCompanyName,
        sellerAddress: po.sellerAddress,
        sellerCity: po.sellerCity,
        sellerState: po.sellerState,
        sellerPincode: po.sellerPincode,
        sellerGstin: po.sellerGstin,
        termsCategory: po.termsCategory ?? null,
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
        branch: po.branch
          ? {
              id: po.branch.id,
              name: po.branch.name,
              code: po.branch.code,
              address: po.branch.address ?? null,
              city: po.branch.city ?? null,
              state: po.branch.state ?? null,
              pincode: po.branch.pincode ?? null,
              gstin: po.branch.gstin ?? null,
            }
          : null,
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
          purchaseOrderDefaultTerms: settings.defaultTerms ?? "",
        },
      },
      fromSignOff: {
        ...fromSignOff,
      },
    };
  }

  async exportPdf(
    id: string,
    actor: JWTPayload,
  ): Promise<{ buffer: Buffer; filename: string }> {
    const context = await this.getExportContext(id, actor);
    const vendorGstin = context.po.vendor.gstNumber
      ?.replace(/\s/g, "")
      .toUpperCase();
    if (vendorGstin && !VENDOR_GSTIN_PATTERN.test(vendorGstin)) {
      throw new AppError(
        "The vendor GSTIN is invalid. Update the vendor record before downloading the PO PDF.",
        400,
      );
    }
    context.po.vendor.gstNumber = vendorGstin || null;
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
            createdByUserId: userOnlyCreatorId(actor),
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

  async getTermsSettings() {
    const settings = await quotationSettingsService.getOrCreate();
    return {
      poDefaultTerms: settings.poDefaultTerms ?? null,
      poTermsPresets:
        (settings.poTermsPresets as Record<string, string | null> | null) ??
        null,
    };
  }

  async updateTermsSettings(dto: {
    poDefaultTerms?: string | null;
    poTermsPresets?: Record<string, string | null | undefined> | null;
  }) {
    await quotationSettingsService.getOrCreate();
    const updated = await prisma.quotationSettings.update({
      where: { id: "default" },
      data: {
        ...(dto.poDefaultTerms !== undefined && {
          poDefaultTerms: dto.poDefaultTerms,
        }),
        ...(dto.poTermsPresets !== undefined && {
          poTermsPresets:
            dto.poTermsPresets === null
              ? Prisma.JsonNull
              : (dto.poTermsPresets as Prisma.InputJsonValue),
        }),
      },
      select: {
        poDefaultTerms: true,
        poTermsPresets: true,
      },
    });
    return {
      poDefaultTerms: updated.poDefaultTerms ?? null,
      poTermsPresets:
        (updated.poTermsPresets as Record<string, string | null> | null) ??
        null,
    };
  }
}

export default new PurchaseOrderService();
