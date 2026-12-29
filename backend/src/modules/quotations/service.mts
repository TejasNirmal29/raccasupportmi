import {
  AuditAction,
  ActorType,
  QuotationApprovalStatus,
  QuotationStatus,
  QuotationVersionChangeType,
} from "@prisma/client.ts";
import { prisma } from "@/lib/prisma.mts";
import { AppError } from "@/middlewares/error.middleware.mts";
import AuditService, {
  auditPerformerFields,
} from "@/utils/audit.service.mts";
import { generateQuoteNo } from "@/utils/generateEntityNo.mts";
import type { JWTPayload } from "@/lib/jwt.mts";
import {
  resolveBranchFilter,
  resolveCreateBranchId,
  assertUserCanAccessBranch,
  assertActorCanAccessCustomer,
} from "@/lib/branch-scope.mts";
import {
  buildQuotationSnapshot,
  buildQuotationTimeline,
  captureQuotationVersionInTx,
  hasQuotationContentChanges,
  redactQuotationSnapshot,
  type QuotationSnapshot,
} from "./version-history.mts";
import quotationRepository, {
  quotationInclude,
  mapQuotation,
} from "./repository.mts";
import { computeQuotationTotals, extractGstStateCode } from "./gst.mts";
import { computeBuybackTotals } from "./buyback.mjs";
import { resolveCompanyStateFromGstCode } from "./gst-state-codes.mts";
import { resolveQuotationGstRegistration } from "./gst-registration.mts";
import { customerContactPhone } from "../customer/contact.mts";
import { DEFAULT_LINE_UOM } from "./line-item-codes.mts";
import quotationSettingsService from "./settings.service.mts";
import quotationExportService from "./export.service.mts";
import quotationStatsService from "./stats.service.mts";
import quotationDuplicateService from "./duplicate.service.mts";
import quotationApprovalService, {
  cancelPendingApprovals,
} from "./approval.service.mts";
import quotationWorkflowService from "./workflow.service.mts";
import { createDraftEnquiryFromQuotationInTx } from "../purchase-enquiries/from-quotation.mts";
import { ensureValidateQuoteProductSnapshots } from "../inventory/product-validate.mts";
import {
  logSyncedProductPurchasePrices,
  planProductPurchasePriceSync,
  syncProductPurchasePricesInTx,
} from "./product-purchase-price-sync.mts";
import quotationEmailService from "./email.service.mts";
import type { QuotationPdfDocumentType } from "./pdf/document-type.mts";
import {
  buildExportContext,
  buildExportFilename,
  buildPreviewQuotation,
  buildQuotationSubjectPdfFilename,
} from "./letter-common.mts";
import type { IQuotation, PaginatedQuotations } from "./interface.mts";
import type {
  CreateQuotationDtoType,
  UpdateQuotationDtoType,
  QuotationListQueryDtoType,
  QuotationStatsQueryDtoType,
  ProductSourcingNotesQueryDtoType,
  BulkStatusDtoType,
  BulkDeleteDtoType,
  CloseQuotationDtoType,
  CreateCommentDtoType,
  ApprovalNotesDtoType,
  RescheduleFollowUpDtoType,
  SendEmailDtoType,
  QuotationExcelExportQueryDtoType,
} from "./dto.mts";
import type { ProductSourcingNoteReference } from "./sourcing-notes.mts";
import { resolveCompletionFollowUpFields } from "./follow-up-schedule.mts";
import { parseQuotationDate } from "./quotation-date.mts";
import { startOfUtcDay, shouldAutoReviveExpired, pickExpiredReviveStatus } from "./quotation-validity.mts";
import type { UpdateQuotationSettingsDtoType } from "./settings.dto.mts";
import type { IQuotationSettings } from "./settings.service.mts";
import type { BrandingSlot } from "./branding-upload.mts";
import { resolveFromSignOff } from "./from-signoff.mts";
import { assertQuotationStatusTransition } from "./status-machine.mts";
import {
  hasQuotationPermission,
  loadQuotationPermsForActor,
} from "./permissions.mts";

/** Hide margin fields from viewers without edit (API + UI). */
function stripInternalLineFields(quotation: IQuotation): IQuotation {
  return {
    ...quotation,
    lineItems: (quotation.lineItems ?? []).map((li) => ({
      ...li,
      purchasePrice: null,
      internalNote: null,
    })),
  };
}

async function maybeStripInternalLineFields(
  quotation: IQuotation,
  actor: JWTPayload,
): Promise<IQuotation> {
  const perms = await loadQuotationPermsForActor(actor);
  if (perms && hasQuotationPermission(perms, "edit")) {
    return quotation;
  }
  return stripInternalLineFields(quotation);
}

function quotationLineCreateData(
  li: {
    sortOrder: number;
    description: string;
    sku?: string | null;
    hsnSac?: string | null;
    uom?: string | null;
    quantity: number;
    unitPrice: number;
    purchasePrice?: number | null;
    discountPercent?: number;
    taxableAmount: number;
    gstRate: number;
    cgst: number;
    sgst: number;
    igst: number;
    lineTotal: number;
    warrantyMonths?: number | null;
    warrantyNotes?: string | null;
    internalNote?: string | null;
    productId?: string | null;
  },
  defaultUom: string,
) {
  return {
    sortOrder: li.sortOrder,
    lineType: "PRODUCT" as const,
    productId: li.productId ?? null,
    description: li.description,
    sku: li.sku?.trim() || null,
    uom: li.uom ?? defaultUom,
    hsnSac: li.hsnSac?.trim() || null,
    quantity: li.quantity,
    unitPrice: li.unitPrice,
    purchasePrice: (() => {
      if (li.purchasePrice == null || li.purchasePrice === undefined) return null;
      const n = Number(li.purchasePrice);
      return Number.isFinite(n) ? n : null;
    })(),
    discountPercent: li.discountPercent ?? 0,
    taxableAmount: li.taxableAmount,
    gstRate: li.gstRate,
    cgst: li.cgst,
    sgst: li.sgst,
    igst: li.igst,
    lineTotal: li.lineTotal,
    warrantyMonths: li.warrantyMonths ?? null,
    warrantyNotes: li.warrantyNotes ?? null,
    internalNote: li.internalNote?.trim() || null,
  };
}

function resolveAddresses(
  dto: CreateQuotationDtoType | UpdateQuotationDtoType,
  customer: {
    companyName: string;
    pocName: string;
    pocPhone: string | null;
    secondaryPocName?: string | null;
    secondaryPocPhone?: string | null;
    address: string | null;
    city: string;
    gstNumber: string | null;
  },
) {
  const billingCompanyName =
    dto.billingCompanyName ?? customer.companyName ?? null;
  const billingContactName = dto.billingContactName ?? customer.pocName ?? null;
  const billingPhone =
    dto.billingPhone ??
    customerContactPhone(customer) ??
    null;
  const billingAddress = dto.billingAddress ?? customer.address ?? null;
  const billingCity = dto.billingCity ?? customer.city ?? null;
  const billingGstNumber =
    dto.billingGstNumber ?? customer.gstNumber ?? null;
  const billingState =
    dto.billingState ??
    resolveCompanyStateFromGstCode(extractGstStateCode(billingGstNumber)) ??
    null;
  const billingPincode = dto.billingPincode ?? null;

  const shippingSameAsBilling = dto.shippingSameAsBilling ?? true;

  if (shippingSameAsBilling) {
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

  return {
    billingCompanyName,
    billingContactName,
    billingPhone,
    billingAddress,
    billingCity,
    billingState,
    billingPincode,
    billingGstNumber,
    shippingSameAsBilling: false,
    shippingCompanyName: dto.shippingCompanyName ?? null,
    shippingContactName: dto.shippingContactName ?? null,
    shippingPhone: dto.shippingPhone ?? null,
    shippingAddress: dto.shippingAddress ?? null,
    shippingCity: dto.shippingCity ?? null,
    shippingState: dto.shippingState ?? null,
    shippingPincode: dto.shippingPincode ?? null,
    shippingGstNumber: dto.shippingGstNumber ?? null,
  };
}

const FOLLOW_UP_ELIGIBLE: QuotationStatus[] = [
  QuotationStatus.SENT,
  QuotationStatus.ACCEPTED,
];

function isQuotationClosed(quotation: {
  status: QuotationStatus;
  closeReason?: string | null;
}): boolean {
  return (
    quotation.status === QuotationStatus.CLOSED ||
    Boolean(quotation.closeReason)
  );
}

class QuotationService {
  private async ensureCustomer(customerId: string, actor?: JWTPayload) {
    const customer = await prisma.customer.findFirst({
      where: { id: customerId, isActive: true },
      select: {
        id: true,
        companyName: true,
        pocName: true,
        pocPhone: true,
        secondaryPocName: true,
        secondaryPocPhone: true,
        address: true,
        city: true,
        gstNumber: true,
        homeBranchId: true,
      },
    });
    if (!customer) throw new AppError("Customer not found", 404);
    if (actor) {
      await assertActorCanAccessCustomer(actor, customerId);
    }
    return customer;
  }

  private async ensureExists(id: string): Promise<IQuotation> {
    const q = await quotationRepository.findById(id);
    if (!q) throw new AppError("Quotation not found", 404);
    return q;
  }

  /** Technicians may only access quotations they created. */
  private assertTechnicianOwns(
    quotation: IQuotation,
    actor: JWTPayload,
  ): void {
    if (actor.role !== "TECHNICIAN") return;
    if (quotation.createdByTechId !== actor.id) {
      throw new AppError("Quotation not found", 404);
    }
  }

  private async ensureQuotationAccess(
    id: string,
    actor: JWTPayload,
  ): Promise<IQuotation> {
    const q = await this.ensureExists(id);
    this.assertTechnicianOwns(q, actor);
    if (!q.branchId) {
      throw new AppError("Quotation has no branch assigned", 500);
    }
    await assertUserCanAccessBranch(actor, q.branchId);
    return q;
  }

  async getAll(
    query: QuotationListQueryDtoType,
    actor: JWTPayload,
  ): Promise<PaginatedQuotations> {
    const branchFilter = await resolveBranchFilter(actor, query.branchId);
    // Never forward raw query.branchId ("all") into Prisma — only the resolved filter.
    const { branchId: _rawBranchId, ...queryWithoutBranch } = query;
    const scoped =
      actor.role === "TECHNICIAN"
        ? {
            ...queryWithoutBranch,
            createdByTechId: actor.id,
            createdByUserId: undefined,
          }
        : queryWithoutBranch;
    return quotationRepository.findAll({
      ...scoped,
      ...("branchId" in branchFilter ? { branchId: branchFilter.branchId } : {}),
    }).then(async (page) => {
      const perms = await loadQuotationPermsForActor(actor);
      if (perms && hasQuotationPermission(perms, "edit")) return page;
      return {
        ...page,
        data: page.data.map(stripInternalLineFields),
      };
    });
  }

  async getById(id: string, actor: JWTPayload): Promise<IQuotation> {
    const q = await this.ensureQuotationAccess(id, actor);
    return maybeStripInternalLineFields(q, actor);
  }

  async getProductSourcingNotes(
    productId: string,
    query: ProductSourcingNotesQueryDtoType,
    actor: JWTPayload,
  ): Promise<ProductSourcingNoteReference[]> {
    const branchFilter = await resolveBranchFilter(actor, query.branchId);
    const scopedBranchId =
      "branchId" in branchFilter ? branchFilter.branchId : undefined;

    return quotationRepository.findProductSourcingNotes({
      productId,
      ...(scopedBranchId ? { branchId: scopedBranchId } : {}),
      ...(actor.role === "TECHNICIAN"
        ? { createdByTechId: actor.id }
        : {}),
      ...(query.excludeQuotationId
        ? { excludeQuotationId: query.excludeQuotationId }
        : {}),
    });
  }

  async getStats(query: QuotationStatsQueryDtoType, actor: JWTPayload) {
    const branchFilter = await resolveBranchFilter(actor, query.branchId);
    const { branchId: _rawBranchId, ...queryWithoutBranch } = query;
    const scoped =
      actor.role === "TECHNICIAN"
        ? { ...queryWithoutBranch, createdByTechId: actor.id }
        : queryWithoutBranch;
    return quotationStatsService.getStats({
      ...scoped,
      ...("branchId" in branchFilter ? { branchId: branchFilter.branchId } : {}),
    });
  }

  async getSettings(): Promise<IQuotationSettings> {
    return quotationSettingsService.getOrCreate();
  }

  async updateSettings(
    dto: UpdateQuotationSettingsDtoType,
    actor: JWTPayload,
    actorType: ActorType,
    ip?: string,
  ): Promise<IQuotationSettings> {
    const settings = await quotationSettingsService.update(dto);
    await AuditService.log({
      action: AuditAction.QUOTATION_SETTINGS_UPDATED,
      actorType,
      ...auditPerformerFields(actor, actorType),
      actorName: actor.name,
      entityType: "QuotationSettings",
      entityId: settings.id,
      detail: { action: "update" },
      ipAddress: ip,
    });
    return settings;
  }

  async uploadBranding(
    slot: BrandingSlot,
    relativePath: string,
    actor: JWTPayload,
    actorType: ActorType,
    ip?: string,
  ): Promise<IQuotationSettings> {
    const settings = await quotationSettingsService.updateBrandingSlot(
      slot,
      relativePath,
    );
    await AuditService.log({
      action: AuditAction.QUOTATION_SETTINGS_UPDATED,
      actorType,
      ...auditPerformerFields(actor, actorType),
      actorName: actor.name,
      entityType: "QuotationSettings",
      entityId: settings.id,
      detail: { action: "upload_branding", slot },
      ipAddress: ip,
    });
    return settings;
  }

  async removeBranding(
    slot: BrandingSlot,
    actor: JWTPayload,
    actorType: ActorType,
    ip?: string,
  ): Promise<IQuotationSettings> {
    const settings = await quotationSettingsService.removeBrandingSlot(slot);
    await AuditService.log({
      action: AuditAction.QUOTATION_SETTINGS_UPDATED,
      actorType,
      ...auditPerformerFields(actor, actorType),
      actorName: actor.name,
      entityType: "QuotationSettings",
      entityId: settings.id,
      detail: { action: "remove_branding", slot },
      ipAddress: ip,
    });
    return settings;
  }

  private async buildExportContext(id: string, actor: JWTPayload) {
    const quotation = await this.getById(id, actor);
    const settings = await quotationSettingsService.getOrCreate();
    return buildExportContext(quotation, settings);
  }

  async exportPdf(
    id: string,
    actor: JWTPayload,
    actorType: ActorType,
    ip?: string,
    documentType: QuotationPdfDocumentType = "PROFORMA_INVOICE",
  ): Promise<{ buffer: Buffer; filename: string }> {
    const context = await this.buildExportContext(id, actor);
    const buffer = await quotationExportService.exportToPdf(context, documentType);
    const filenameBase = buildExportFilename(
      context.quotation.customer?.companyName ||
        context.quotation.billingCompanyName,
      context.quotation.issueDate,
      "pdf",
    );
    const fallbackFilename = filenameBase.replace(
      /\.pdf$/i,
      ` - ${documentType === "QUOTATION" ? "Quotation" : "Proforma Invoice"}.pdf`,
    );
    const filename = buildQuotationSubjectPdfFilename(
      context.quotation.notes,
      fallbackFilename,
      documentType,
    );
    await AuditService.log({
      action: AuditAction.QUOTATION_EXPORTED,
      actorType,
      ...auditPerformerFields(actor, actorType),
      actorName: actor.name,
      entityType: "Quotation",
      entityId: id,
      detail: {
        quoteNo: context.quotation.quoteNo,
        format: "pdf",
        documentType,
        filename,
      },
      ipAddress: ip,
    });
    return { buffer, filename };
  }

  async exportExcel(
    id: string,
    actor: JWTPayload,
    actorType: ActorType,
    ip?: string,
    options: QuotationExcelExportQueryDtoType = { columns: "" },
  ): Promise<{ buffer: Buffer; filename: string }> {
    const context = await this.buildExportContext(id, actor);
    const allowedColumns = new Set([
      "sl", "description", "hsn", "qty", "per", "rate", "disc", "gst",
      "amount", "purchaseColumns", "purchasePrice", "purchaseTotalAmount", "internalNote",
    ]);
    const rawSelected = options.columns
      .split(",")
      .map((value) => value.trim())
      .filter((value) => allowedColumns.has(value));
    const selected: string[] = [];
    for (const col of rawSelected) {
      if (
        col === "purchaseColumns" ||
        col === "purchasePrice" ||
        col === "purchaseTotalAmount"
      ) {
        if (!selected.includes("purchasePrice")) selected.push("purchasePrice");
        if (!selected.includes("purchaseTotalAmount")) {
          selected.push("purchaseTotalAmount");
        }
      } else if (!selected.includes(col)) {
        selected.push(col);
      }
    }
    const hasPurchase = selected.includes("purchasePrice");
    const lineItemColumns = selected.length ? selected : undefined;
    context.excelColumns = {
      showPurchasePrice: hasPurchase,
      showPurchaseTotalAmount: hasPurchase,
      showInternalNote: selected.includes("internalNote"),
      lineItemColumns,
    };
    const buffer = await quotationExportService.exportToExcel(context);
    const filename = buildExportFilename(
      context.quotation.customer?.companyName ||
        context.quotation.billingCompanyName,
      context.quotation.issueDate,
      "xlsx",
    );
    await AuditService.log({
      action: AuditAction.QUOTATION_EXPORTED,
      actorType,
      ...auditPerformerFields(actor, actorType),
      actorName: actor.name,
      entityType: "Quotation",
      entityId: id,
      detail: {
        quoteNo: context.quotation.quoteNo,
        format: "xlsx",
        filename,
      },
      ipAddress: ip,
    });
    return { buffer, filename };
  }

  async exportProductsExcel(
    id: string,
    actor: JWTPayload,
    actorType: ActorType,
    ip?: string,
  ): Promise<{ buffer: Buffer; filename: string }> {
    const context = await this.buildExportContext(id, actor);
    const buffer = await quotationExportService.exportProductsToExcel(context);
    const filename = buildExportFilename(
      context.quotation.customer?.companyName ||
        context.quotation.billingCompanyName,
      context.quotation.issueDate,
      "xlsx",
    ).replace(/\.xlsx$/i, "-products.xlsx");
    await AuditService.log({
      action: AuditAction.QUOTATION_EXPORTED,
      actorType,
      ...auditPerformerFields(actor, actorType),
      actorName: actor.name,
      entityType: "Quotation",
      entityId: id,
      detail: {
        quoteNo: context.quotation.quoteNo,
        format: "xlsx_products",
        filename,
      },
      ipAddress: ip,
    });
    return { buffer, filename };
  }

  async previewPdf(
    documentType: QuotationPdfDocumentType = "PROFORMA_INVOICE",
  ): Promise<{ buffer: Buffer; filename: string }> {
    const settings = await quotationSettingsService.getOrCreate();
    const quotation = buildPreviewQuotation(settings);
    const context = buildExportContext(quotation, settings);
    const buffer = await quotationExportService.exportToPdf(context, documentType);
    const fallbackFilename = `${documentType === "QUOTATION" ? "Quotation" : "Proforma Invoice"} Preview.pdf`;
    return {
      buffer,
      filename: buildQuotationSubjectPdfFilename(
        quotation.notes,
        fallbackFilename,
        documentType,
      ),
    };
  }

  private async loadActorContact(
    actor: JWTPayload,
    actorType: ActorType,
  ): Promise<{
    phone?: string | null;
    email?: string | null;
    designation?: string | null;
  }> {
    if (actorType === ActorType.TECHNICIAN) {
      const tech = await prisma.technician.findUnique({
        where: { id: actor.id },
        select: { phone: true, email: true },
      });
      return { phone: tech?.phone, email: tech?.email };
    }
    const user = await prisma.user.findUnique({
      where: { id: actor.id },
      select: { phone: true, email: true, designation: true },
    });
    return {
      phone: user?.phone,
      email: user?.email,
      designation: user?.designation,
    };
  }

  async create(
    dto: CreateQuotationDtoType,
    actor: JWTPayload,
    actorType: ActorType,
    ip?: string,
  ): Promise<IQuotation> {
    const customer = await this.ensureCustomer(dto.customerId, actor);
    const addresses = resolveAddresses(dto, customer);
    const placeOfSupply =
      dto.placeOfSupply ??
      (dto.shippingSameAsBilling === false
        ? dto.shippingState ?? addresses.billingState
        : addresses.billingState) ??
      null;
    const customerRow = await prisma.customer.findUnique({
      where: { id: customer.id },
      select: { homeBranchId: true },
    });
    const branchId = await resolveCreateBranchId(
      actor,
      dto.branchId ?? customerRow?.homeBranchId,
    );
    const settings = await quotationSettingsService.getOrCreate();
    const registrationSettings = {
      ...settings,
      companyGstState:
        settings.companyGstState?.trim() ||
        (await quotationSettingsService.resolveCompanyGstState()),
    };
    const gstEnabled = dto.gstEnabled ?? settings.gstEnabled !== false;
    const branch = branchId
      ? await prisma.branch.findUnique({
          where: { id: branchId },
          select: { gstin: true, state: true },
        })
      : null;
    const { companyGstin, companyGstState } = gstEnabled
      ? resolveQuotationGstRegistration(branch, registrationSettings)
      : { companyGstin: null, companyGstState: null };
    const profileContact = await this.loadActorContact(actor, actorType);
    const fromSignOff = resolveFromSignOff({
      actor,
      actorType,
      body: dto,
      profileContact,
    });

    const showSkuHsn = dto.showSkuHsn ?? false;
    const showUom = dto.showUom ?? settings.showUom !== false;
    const showDiscount = dto.showDiscount ?? false;
    if (gstEnabled && !companyGstState?.trim()) {
      throw new AppError(
        "Company GST state is not configured. Set it in Quotation Settings before creating GST quotations.",
        400,
      );
    }
    const lineItems = await ensureValidateQuoteProductSnapshots(
      dto.lineItems,
      actor,
      ip,
    );
    const lineItemsForTotals = lineItems.map((li) => ({
      ...li,
      gstRate: gstEnabled ? li.gstRate : 0,
      discountPercent: showDiscount ? li.discountPercent : 0,
      uom: showUom ? li.uom : li.uom || settings.defaultUom || "No.",
    }));

    const totals = computeQuotationTotals(lineItemsForTotals, {
      companyGstState: gstEnabled ? companyGstState : null,
      customerGstNumber: gstEnabled
        ? addresses.billingGstNumber ?? customer.gstNumber
        : null,
      placeOfSupply: gstEnabled ? placeOfSupply : null,
      gstEnabled,
    });

    const createStatus = QuotationStatus.DRAFT;
    await assertQuotationStatusTransition(null, createStatus, actor);

    const actorPerms = await loadQuotationPermsForActor(actor);
    const plannedPriceSyncs = hasQuotationPermission(actorPerms, "edit")
      ? planProductPurchasePriceSync(lineItems)
      : [];

    const { created, syncedPriceChanges } = await prisma.$transaction(
      async (tx) => {
        const quoteNo = await generateQuoteNo(tx);
        const createdQuote = await tx.quotation.create({
        data: {
          quoteNo,
          customerId: customer.id,
          status: createStatus,
          issueDate: dto.issueDate,
          validUntil: dto.validUntil,
          subtotal: totals.subtotal,
          discountTotal: totals.discountTotal,
          cgstAmount: totals.cgstAmount,
          sgstAmount: totals.sgstAmount,
          igstAmount: totals.igstAmount,
          taxTotal: totals.taxTotal,
          grandTotal: totals.grandTotal,
          ...computeBuybackTotals(dto.buybacks ?? [], totals.grandTotal),
          placeOfSupply,
          isInterState: totals.isInterState,
          gstEnabled,
          showSkuHsn,
          showUom,
          showDiscount,
          pricingMode: dto.pricingMode ?? "PER_LINE",
          combinedProductTotal:
            dto.pricingMode === "TOTAL" ? dto.combinedProductTotal ?? null : null,
          companyGstState: gstEnabled ? companyGstState : null,
          companyGstin: gstEnabled ? companyGstin : null,
          ...addresses,
          referenceNo: dto.referenceNo ?? null,
          currency: dto.currency ?? settings.defaultCurrency ?? "INR",
          salespersonUserId: dto.salespersonUserId ?? settings.salespersonDefaultId ?? null,
          terms: dto.terms ?? settings.defaultTerms ?? null,
          termsCategory: dto.termsCategory ?? "GENERAL",
          notes: dto.notes ?? null,
          fromName: fromSignOff.fromName,
          fromTitle: fromSignOff.fromTitle,
          fromPhone: fromSignOff.fromPhone,
          fromEmail: fromSignOff.fromEmail,
          branchId,
          createdByUserId: actor.role === "SUPER_ADMIN" ? actor.id : null,
          createdByTechId: actor.role === "TECHNICIAN" ? actor.id : null,
          createdByActorName: actor.name,
          lineItems: {
            create: totals.lineItems.map((li, index) =>
              quotationLineCreateData(
                {
                  ...li,
                  gstRate: Number(lineItems[index]?.gstRate) || 0,
                  discountPercent: Number(lineItems[index]?.discountPercent) || 0,
                },
                settings.defaultUom ?? DEFAULT_LINE_UOM,
              ),
            ),
          },
          buybacks: {
            create: (dto.buybacks ?? []).map((b, idx) => ({
              sortOrder: idx,
              productId: b.productId ?? null,
              productName: b.productName,
              sku: b.sku ?? null,
              quantity: b.quantity ?? 1,
              totalCost: b.totalCost,
              remarks: b.remarks ?? null,
            })),
          },
        },
        include: quotationInclude,
      });

      const syncedPriceChanges = await syncProductPurchasePricesInTx(
        tx,
        plannedPriceSyncs,
      );

      await captureQuotationVersionInTx(tx, {
        quotationId: createdQuote.id,
        changeType: QuotationVersionChangeType.CREATE,
        snapshot: buildQuotationSnapshot(createdQuote),
        summary: "Initial quotation created",
        actorUserId: actor.role === "SUPER_ADMIN" ? actor.id : null,
        actorTechId: actor.role === "TECHNICIAN" ? actor.id : null,
        actorName: actor.name,
      });

      return { created: createdQuote, syncedPriceChanges };
    });

    await logSyncedProductPurchasePrices({
      changes: syncedPriceChanges,
      actor,
      actorType,
      quotationId: created.id,
      quoteNo: created.quoteNo,
      ip,
    });

    await quotationWorkflowService.recordStatusChange({
      quotationId: created.id,
      fromStatus: null,
      toStatus: createStatus,
      changedByUserId: actor.id,
      changedByName: actor.name,
      note: "Quotation created",
    });

    await AuditService.log({
      action: AuditAction.QUOTATION_CREATED,
      actorType,
      ...auditPerformerFields(actor, actorType),
      actorName: actor.name,
      entityType: "Quotation",
      entityId: created.id,
      detail: { quoteNo: created.quoteNo },
      ipAddress: ip,
    });

    return mapQuotation(created);
  }

  async update(
    id: string,
    dto: UpdateQuotationDtoType,
    actor: JWTPayload,
    actorType: ActorType,
    ip?: string,
  ): Promise<IQuotation> {
    const existing = await this.ensureQuotationAccess(id, actor);

    // ACCEPTED and EXPIRED stay editable (extend validity / revive).
    // Truly closed quotes cannot be mutated — use Duplicate for a new draft.
    const lockedStatuses: QuotationStatus[] = [
      QuotationStatus.REJECTED,
      QuotationStatus.CONVERTED,
      QuotationStatus.CLOSED,
    ];
    if (lockedStatuses.includes(existing.status)) {
      throw new AppError(
        `Cannot edit a ${existing.status.toLowerCase()} quotation. Duplicate it to create a new draft.`,
        400,
      );
    }

    const pendingApproval = await prisma.quotationApproval.findFirst({
      where: {
        quotationId: id,
        status: QuotationApprovalStatus.PENDING,
      },
      select: { id: true },
    });
    // Approval UI was removed — cancel stale PENDING rows so edits are not blocked.
    if (pendingApproval) {
      await cancelPendingApprovals(
        id,
        "Cancelled because quotation was edited (approval flow retired)",
      );
    }

    const customerId = dto.customerId ?? existing.customerId;
    const customer = await this.ensureCustomer(customerId, actor);
    const addresses = resolveAddresses(
      {
        billingCompanyName:
          dto.billingCompanyName ?? existing.billingCompanyName,
        billingContactName:
          dto.billingContactName ?? existing.billingContactName,
        billingPhone: dto.billingPhone ?? existing.billingPhone,
        billingAddress: dto.billingAddress ?? existing.billingAddress,
        billingCity: dto.billingCity ?? existing.billingCity,
        billingState: dto.billingState ?? existing.billingState,
        billingPincode: dto.billingPincode ?? existing.billingPincode,
        billingGstNumber:
          dto.billingGstNumber !== undefined
            ? dto.billingGstNumber
            : existing.billingGstNumber,
        shippingSameAsBilling:
          dto.shippingSameAsBilling ?? existing.shippingSameAsBilling,
        shippingCompanyName:
          dto.shippingCompanyName ?? existing.shippingCompanyName,
        shippingContactName:
          dto.shippingContactName ?? existing.shippingContactName,
        shippingPhone: dto.shippingPhone ?? existing.shippingPhone,
        shippingAddress: dto.shippingAddress ?? existing.shippingAddress,
        shippingCity: dto.shippingCity ?? existing.shippingCity,
        shippingState: dto.shippingState ?? existing.shippingState,
        shippingPincode: dto.shippingPincode ?? existing.shippingPincode,
        shippingGstNumber:
          dto.shippingGstNumber !== undefined
            ? dto.shippingGstNumber
            : existing.shippingGstNumber,
      } as UpdateQuotationDtoType,
      customer,
    );
    const placeOfSupply =
      dto.placeOfSupply !== undefined
        ? dto.placeOfSupply
        : dto.shippingState !== undefined || dto.shippingSameAsBilling !== undefined
          ? (dto.shippingSameAsBilling ?? existing.shippingSameAsBilling)
            ? addresses.billingState
            : addresses.shippingState ?? addresses.billingState
          : existing.placeOfSupply ?? addresses.billingState;
    const nextBranchId =
      dto.branchId !== undefined && dto.branchId.trim()
        ? dto.branchId.trim()
        : existing.branchId;
    if (nextBranchId !== existing.branchId) {
      await assertUserCanAccessBranch(actor, nextBranchId);
    }

    const lineSource = dto.lineItems
      ? await ensureValidateQuoteProductSnapshots(dto.lineItems, actor, ip)
      : existing.lineItems.map((li) => ({
          lineType: "PRODUCT" as const,
          description: li.description,
          sku: li.sku,
          uom: li.uom,
          hsnSac: li.hsnSac,
          quantity: li.quantity,
          unitPrice: li.unitPrice,
          purchasePrice: li.purchasePrice,
          discountPercent: li.discountPercent,
          gstRate: li.gstRate,
          warrantyMonths: li.warrantyMonths,
          warrantyNotes: li.warrantyNotes,
          internalNote: li.internalNote,
          productId: li.productId,
        }));

    const settings = await quotationSettingsService.getOrCreate();
    const registrationSettings = {
      ...settings,
      companyGstState:
        settings.companyGstState?.trim() ||
        (await quotationSettingsService.resolveCompanyGstState()),
    };
    const gstEnabled = dto.gstEnabled ?? existing.gstEnabled !== false;
    const gstModeChanged =
      dto.gstEnabled !== undefined &&
      dto.gstEnabled !== (existing.gstEnabled !== false);
    const refreshGstRegistration =
      existing.status === QuotationStatus.DRAFT ||
      (gstModeChanged && gstEnabled) ||
      (gstEnabled && nextBranchId !== existing.branchId);
    const persistGstSnapshot =
      existing.status === QuotationStatus.DRAFT ||
      gstModeChanged ||
      (gstEnabled && nextBranchId !== existing.branchId);
    const branch = refreshGstRegistration && gstEnabled && nextBranchId
      ? await prisma.branch.findUnique({
          where: { id: nextBranchId },
          select: { gstin: true, state: true },
        })
      : null;
    const registration = !gstEnabled
      ? { companyGstin: null, companyGstState: null }
      : refreshGstRegistration
        ? resolveQuotationGstRegistration(branch, registrationSettings)
        : {
          companyGstin: existing.companyGstin ?? settings.companyGstin ?? null,
          companyGstState:
            existing.companyGstState?.trim() ||
            (await quotationSettingsService.resolveCompanyGstState()),
        };
    const { companyGstin, companyGstState } = registration;
    // Presentation and discount settings remain editable for every status that
    // passed the locked-status guard above, including EXPIRED quotations.
    // An explicit GST-mode change is allowed for editable statuses and is
    // recalculated below; closed/rejected/converted quotations remain locked.
    const showSkuHsn = dto.showSkuHsn ?? existing.showSkuHsn === true;
    const showUom = dto.showUom ?? existing.showUom !== false;
    const showDiscount = dto.showDiscount ?? existing.showDiscount === true;
    if (gstEnabled && !companyGstState?.trim()) {
      throw new AppError(
        "Company GST state is not configured. Set it in Quotation Settings before updating GST quotations.",
        400,
      );
    }
    const profileContact = await this.loadActorContact(actor, actorType);
    const fromSignOff = resolveFromSignOff({
      actor,
      actorType,
      body: dto,
      profileContact,
      existing: {
        fromName: existing.fromName,
        fromTitle: existing.fromTitle,
        fromPhone: existing.fromPhone,
        fromEmail: existing.fromEmail,
      },
    });

    const lineItemsForTotals = lineSource.map((li) => ({
      ...li,
      gstRate: gstEnabled ? li.gstRate : 0,
      discountPercent: showDiscount ? li.discountPercent : 0,
    }));

    const totals = computeQuotationTotals(lineItemsForTotals, {
      companyGstState: gstEnabled ? companyGstState : null,
      customerGstNumber: gstEnabled
        ? addresses.billingGstNumber ?? customer.gstNumber
        : null,
      placeOfSupply: gstEnabled ? placeOfSupply : null,
      gstEnabled,
    });

    // Merged date validation (partial PATCH may only send one date).
    const nextIssueDate = dto.issueDate ?? existing.issueDate;
    const nextValidUntil = dto.validUntil ?? existing.validUntil;
    if (nextValidUntil < nextIssueDate) {
      throw new AppError(
        "Valid until must be on or after issue date",
        400,
      );
    }

    let nextStatus = dto.status ?? existing.status;
    let autoRevivedFromExpired = false;

    // Senior rule: EXPIRED is derived from validity. Extending validUntil into
    // a still-current window commits the quote back to its pre-expire status
    // (usually SENT). Callers may still choose DRAFT or SENT explicitly.
    if (shouldAutoReviveExpired(existing.status, nextValidUntil)) {
      const explicit =
        dto.status === QuotationStatus.DRAFT ||
        dto.status === QuotationStatus.SENT;
      if (explicit) {
        nextStatus = dto.status!;
      } else {
        const lastExpire = await prisma.quotationStatusHistory.findFirst({
          where: {
            quotationId: id,
            toStatus: QuotationStatus.EXPIRED,
          },
          orderBy: { createdAt: "desc" },
          select: { fromStatus: true },
        });
        nextStatus = pickExpiredReviveStatus({
          lastFromStatusBeforeExpire: lastExpire?.fromStatus,
          sentAt: existing.sentAt,
        });
      }
      autoRevivedFromExpired = nextStatus !== QuotationStatus.EXPIRED;
    }

    if (
      nextStatus !== QuotationStatus.DRAFT &&
      lineSource.length < 1
    ) {
      throw new AppError(
        "At least one line item is required before leaving draft",
        400,
      );
    }
    if (nextStatus !== existing.status) {
      await assertQuotationStatusTransition(
        existing.status,
        nextStatus,
        actor,
      );
    }

    const completionFields = await resolveCompletionFollowUpFields(
      existing,
      nextStatus,
    );
    const reopenDraftFields =
      nextStatus === QuotationStatus.DRAFT &&
      (existing.status === QuotationStatus.SENT ||
        existing.status === QuotationStatus.ACCEPTED)
        ? {
            completedAt: null,
            nextFollowUpAt: null,
            sentAt: null,
          }
        : {};

    const actorPerms = dto.lineItems
      ? await loadQuotationPermsForActor(actor)
      : null;
    const plannedPriceSyncs =
      dto.lineItems && hasQuotationPermission(actorPerms, "edit")
        ? planProductPurchasePriceSync(lineSource, existing.lineItems)
        : [];

    const { updated, syncedPriceChanges } = await prisma.$transaction(
      async (tx) => {
      if (dto.lineItems) {
        await tx.quotationLineItem.deleteMany({ where: { quotationId: id } });
      }

      if (nextStatus !== existing.status) {
        await cancelPendingApprovals(
          id,
          `Cancelled due to status change to ${nextStatus}`,
          tx,
        );
      }

      if (dto.buybacks !== undefined) {
        if (
          existing.status !== QuotationStatus.DRAFT &&
          existing.status !== QuotationStatus.SENT &&
          (existing.status as string) !== "COMPLETED"
        ) {
          throw new AppError(
            "Buybacks can only be edited on DRAFT, COMPLETED, or SENT quotations. Create a quotation revision to modify buybacks on other statuses.",
            400,
          );
        }
        const existingAllocation = await tx.quotationBuybackAllocation.findUnique({
          where: { quotationId: id },
          select: { id: true },
        });
        if (existingAllocation) {
          throw new AppError(
            "Buybacks cannot be edited directly after a Customer PO has been allocated to this quotation. Create a PO revision instead.",
            409,
          );
        }
      }
      const effectiveBuybacks = dto.buybacks ?? (existing as any).buybacks ?? [];
      const buybackTotals = computeBuybackTotals(effectiveBuybacks, totals.grandTotal);

      const nextPricingMode = dto.pricingMode ?? existing.pricingMode ?? "PER_LINE";
      const nextCombinedProductTotal =
        nextPricingMode === "TOTAL"
          ? (dto.combinedProductTotal ?? existing.combinedProductTotal)
          : null;

      const versioned = dto.expectedUpdatedAt
        ? await tx.quotation.updateMany({
            where: { id, updatedAt: dto.expectedUpdatedAt },
            data: {
              customerId,
              ...(nextBranchId !== existing.branchId ? { branchId: nextBranchId } : {}),
              status: nextStatus,
              ...completionFields,
              ...reopenDraftFields,
              issueDate: dto.issueDate ?? existing.issueDate,
              validUntil: dto.validUntil ?? existing.validUntil,
              subtotal: totals.subtotal,
              discountTotal: totals.discountTotal,
              cgstAmount: totals.cgstAmount,
              sgstAmount: totals.sgstAmount,
              igstAmount: totals.igstAmount,
              taxTotal: totals.taxTotal,
              grandTotal: totals.grandTotal,
              ...buybackTotals,
              placeOfSupply,
              isInterState: totals.isInterState,
              pricingMode: nextPricingMode,
              combinedProductTotal: nextCombinedProductTotal,
              showSkuHsn,
              showUom,
              showDiscount,
              ...(persistGstSnapshot
                ? {
                    gstEnabled,
                    companyGstState: gstEnabled ? companyGstState : null,
                    companyGstin: gstEnabled ? companyGstin : null,
                  }
                : !existing.companyGstState && companyGstState ? { companyGstState } : {}),
              ...addresses,
              referenceNo: dto.referenceNo !== undefined ? dto.referenceNo : existing.referenceNo,
              currency: dto.currency !== undefined ? dto.currency : existing.currency,
              salespersonUserId: dto.salespersonUserId !== undefined ? dto.salespersonUserId : existing.salespersonUserId,
              terms: dto.terms !== undefined ? dto.terms : existing.terms,
              termsCategory: dto.termsCategory !== undefined ? dto.termsCategory : existing.termsCategory,
              notes: dto.notes !== undefined ? dto.notes : existing.notes,
              fromName: fromSignOff.fromName,
              fromTitle: fromSignOff.fromTitle,
              fromPhone: fromSignOff.fromPhone,
              fromEmail: fromSignOff.fromEmail,
            },
          })
        : { count: 1 };

      if (versioned.count !== 1) {
        throw new AppError(
          "Quotation was changed by another user. Reload it and try again.",
          409,
        );
      }

      const updated = await tx.quotation.update({
        where: { id },
        data: {
          customerId,
          ...(nextBranchId !== existing.branchId
            ? { branchId: nextBranchId }
            : {}),
          status: nextStatus,
          ...completionFields,
          ...reopenDraftFields,
          issueDate: dto.issueDate ?? existing.issueDate,
          validUntil: dto.validUntil ?? existing.validUntil,
          subtotal: totals.subtotal,
          discountTotal: totals.discountTotal,
          cgstAmount: totals.cgstAmount,
          sgstAmount: totals.sgstAmount,
          igstAmount: totals.igstAmount,
          taxTotal: totals.taxTotal,
          grandTotal: totals.grandTotal,
          ...buybackTotals,
          pricingMode: nextPricingMode,
          combinedProductTotal: nextCombinedProductTotal,
          placeOfSupply,
          isInterState: totals.isInterState,
          showSkuHsn,
          showUom,
          showDiscount,
          ...(persistGstSnapshot
            ? {
                gstEnabled,
                companyGstState: gstEnabled ? companyGstState : null,
                companyGstin: gstEnabled ? companyGstin : null,
              }
            : !existing.companyGstState && companyGstState
              ? { companyGstState }
              : {}),
          ...addresses,
          referenceNo:
            dto.referenceNo !== undefined ? dto.referenceNo : existing.referenceNo,
          currency: dto.currency !== undefined ? dto.currency : existing.currency,
          salespersonUserId:
            dto.salespersonUserId !== undefined
              ? dto.salespersonUserId
              : existing.salespersonUserId,
          terms: dto.terms !== undefined ? dto.terms : existing.terms,
          termsCategory:
            dto.termsCategory !== undefined
              ? dto.termsCategory
              : existing.termsCategory,
          notes: dto.notes !== undefined ? dto.notes : existing.notes,
          fromName: fromSignOff.fromName,
          fromTitle: fromSignOff.fromTitle,
          fromPhone: fromSignOff.fromPhone,
          fromEmail: fromSignOff.fromEmail,
          ...(dto.buybacks !== undefined
            ? {
                buybacks: {
                  deleteMany: {},
                  create: dto.buybacks.map((b, idx) => ({
                    sortOrder: idx,
                    productId: b.productId ?? null,
                    productName: b.productName,
                    sku: b.sku ?? null,
                    quantity: b.quantity ?? 1,
                    totalCost: b.totalCost,
                    remarks: b.remarks ?? null,
                  })),
                },
              }
            : {}),
          ...(dto.lineItems
            ? {
                lineItems: {
                  create: totals.lineItems.map((li, index) =>
                    quotationLineCreateData(
                      {
                        ...li,
                        gstRate: Number(lineSource[index]?.gstRate) || 0,
                        discountPercent:
                          Number(lineSource[index]?.discountPercent) || 0,
                      },
                      li.uom ??
                        existing.lineItems[li.sortOrder]?.uom ??
                        DEFAULT_LINE_UOM,
                    ),
                  ),
                },
              }
            : existing.lineItems.length > 0
              ? {
                  lineItems: {
                    update: totals.lineItems.flatMap((li, index) => {
                      const existingLine = existing.lineItems[index];
                      if (!existingLine) return [];
                      return [
                        {
                          where: { id: existingLine.id },
                          data: {
                            taxableAmount: li.taxableAmount,
                            cgst: li.cgst,
                            sgst: li.sgst,
                            igst: li.igst,
                            lineTotal: li.lineTotal,
                          },
                        },
                      ];
                    }),
                  },
                }
              : {}),
        },
        include: quotationInclude,
      });

      const syncedPriceChanges = await syncProductPurchasePricesInTx(
        tx,
        plannedPriceSyncs,
      );

      const finalQuote =
        (nextStatus === QuotationStatus.SENT ||
          nextStatus === QuotationStatus.ACCEPTED) &&
        existing.status !== QuotationStatus.SENT &&
        existing.status !== QuotationStatus.ACCEPTED
          ? await (async () => {
              await createDraftEnquiryFromQuotationInTx(tx, id, actor);
              return tx.quotation.findFirstOrThrow({
                where: { id },
                include: quotationInclude,
              });
            })()
          : updated;

      const beforeSnapshot = buildQuotationSnapshot(existing);
      const afterSnapshot = buildQuotationSnapshot(finalQuote);
      if (hasQuotationContentChanges(beforeSnapshot, afterSnapshot)) {
        await captureQuotationVersionInTx(tx, {
          quotationId: id,
          changeType: QuotationVersionChangeType.UPDATE,
          snapshot: afterSnapshot,
          summary: "Quotation content updated",
          actorUserId: actor.role === "SUPER_ADMIN" ? actor.id : null,
          actorTechId: actor.role === "TECHNICIAN" ? actor.id : null,
          actorName: actor.name,
        });
      }

      return { updated: finalQuote, syncedPriceChanges };
    });

    await logSyncedProductPurchasePrices({
      changes: syncedPriceChanges,
      actor,
      actorType,
      quotationId: id,
      quoteNo: existing.quoteNo,
      ip,
    });

    if (existing.status !== nextStatus) {
      await quotationWorkflowService.recordStatusChange({
        quotationId: id,
        fromStatus: existing.status,
        toStatus: nextStatus,
        changedByUserId: actor.id,
        changedByName: actor.name,
        note: autoRevivedFromExpired
          ? "Auto-revived after validity date was extended"
          : "Status updated",
      });
    }

    await AuditService.log({
      action: AuditAction.QUOTATION_UPDATED,
      actorType,
      ...auditPerformerFields(actor, actorType),
      actorName: actor.name,
      entityType: "Quotation",
      entityId: id,
      detail: {
        quoteNo: existing.quoteNo,
          ...(gstModeChanged
            ? {
                gstModeChanged: {
                  from: existing.gstEnabled !== false,
                  to: dto.gstEnabled,
                },
              }
            : {}),
        ...(nextBranchId !== existing.branchId
          ? {
              branchTransferred: true,
              fromBranchId: existing.branchId,
              toBranchId: nextBranchId,
            }
          : {}),
      },
      ipAddress: ip,
    });

    return mapQuotation(updated);
  }

  async rescheduleFollowUp(
    id: string,
    dto: RescheduleFollowUpDtoType,
    actor: JWTPayload,
    actorType: ActorType,
    ip?: string,
  ): Promise<IQuotation> {
    const existing = await this.ensureQuotationAccess(id, actor);
    if (!FOLLOW_UP_ELIGIBLE.includes(existing.status)) {
      throw new AppError(
        "Follow-up can only be rescheduled on completed or accepted quotes",
        400,
      );
    }
    if (isQuotationClosed(existing)) {
      throw new AppError("This quote is already closed", 400);
    }

    const nextFollowUpAt = startOfUtcDay(parseQuotationDate(dto.nextFollowUpAt));
    if (nextFollowUpAt.getTime() < startOfUtcDay(new Date()).getTime()) {
      throw new AppError("Follow-up date cannot be in the past", 400);
    }
    const updated = await prisma.quotation.update({
      where: { id },
      data: { nextFollowUpAt },
      include: quotationInclude,
    });

    await quotationWorkflowService.recordStatusChange({
      quotationId: id,
      fromStatus: existing.status,
      toStatus: existing.status,
      changedByUserId: actor.id,
      changedByName: actor.name,
      note: `Follow-up rescheduled to ${nextFollowUpAt.toISOString().slice(0, 10)}`,
    });

    await AuditService.log({
      action: AuditAction.QUOTATION_UPDATED,
      actorType,
      ...auditPerformerFields(actor, actorType),
      actorName: actor.name,
      entityType: "Quotation",
      entityId: id,
      detail: {
        quoteNo: existing.quoteNo,
        nextFollowUpAt: nextFollowUpAt.toISOString().slice(0, 10),
      },
      ipAddress: ip,
    });

    return mapQuotation(updated);
  }

  async closeFromFollowUp(
    id: string,
    dto: CloseQuotationDtoType,
    actor: JWTPayload,
    actorType: ActorType,
    ip?: string,
  ): Promise<IQuotation> {
    const existing = await this.ensureQuotationAccess(id, actor);
    if (!FOLLOW_UP_ELIGIBLE.includes(existing.status)) {
      throw new AppError(
        "Only completed or accepted quotes can be closed from follow-up",
        400,
      );
    }
    if (isQuotationClosed(existing)) {
      throw new AppError("This quote is already closed", 400);
    }

    const note = dto.closeReasonNote?.trim() || null;

    const updated = await prisma.quotation.update({
      where: { id },
      data: {
        status: QuotationStatus.CLOSED,
        closeReason: dto.closeReason,
        closeReasonNote: note,
        closedAt: new Date(),
        nextFollowUpAt: null,
      },
      include: quotationInclude,
    });

    await quotationWorkflowService.recordStatusChange({
      quotationId: id,
      fromStatus: existing.status,
      toStatus: QuotationStatus.CLOSED,
      changedByUserId: actor.id,
      changedByName: actor.name,
      note: `Closed: ${dto.closeReason}${note ? ` — ${note}` : ""}`,
    });

    await AuditService.log({
      action: AuditAction.QUOTATION_UPDATED,
      actorType,
      ...auditPerformerFields(actor, actorType),
      actorName: actor.name,
      entityType: "Quotation",
      entityId: id,
      detail: { quoteNo: existing.quoteNo, closeReason: dto.closeReason },
      ipAddress: ip,
    });

    return mapQuotation(updated);
  }

  async delete(
    id: string,
    actor: JWTPayload,
    actorType: ActorType,
    ip?: string,
  ): Promise<void> {
    const existing = await this.ensureQuotationAccess(id, actor);
    await prisma.$transaction(async (tx) => {
      await cancelPendingApprovals(
        id,
        "Cancelled due to quotation deletion",
        tx,
      );
      await tx.quotation.update({
        where: { id },
        data: { isDeleted: true, deletedAt: new Date() },
      });
    });
    await AuditService.log({
      action: AuditAction.QUOTATION_DELETED,
      actorType,
      ...auditPerformerFields(actor, actorType),
      actorName: actor.name,
      entityType: "Quotation",
      entityId: id,
      detail: { quoteNo: existing.quoteNo },
      ipAddress: ip,
    });
  }

  async bulkUpdateStatus(
    dto: BulkStatusDtoType,
    actor: JWTPayload,
    actorType: ActorType,
    ip?: string,
  ): Promise<{
    updated: number;
    failed: number;
    results: Array<{ id: string; ok: boolean; message?: string }>;
  }> {
    let updated = 0;
    let failed = 0;
    const results: Array<{ id: string; ok: boolean; message?: string }> = [];
    for (const id of dto.ids) {
      try {
        await this.update(
          id,
          { status: dto.status } as UpdateQuotationDtoType,
          actor,
          actorType,
          ip,
        );
        updated += 1;
        results.push({ id, ok: true });
      } catch (error) {
        failed += 1;
        results.push({
          id,
          ok: false,
          message: error instanceof AppError ? error.message : "Update failed",
        });
      }
    }
    return { updated, failed, results };
  }

  async bulkDelete(
    dto: BulkDeleteDtoType,
    actor: JWTPayload,
    actorType: ActorType,
    ip?: string,
  ): Promise<{ deleted: number }> {
    let deleted = 0;
    for (const id of dto.ids) {
      try {
        await this.delete(id, actor, actorType, ip);
        deleted += 1;
      } catch {
        /* skip */
      }
    }
    return { deleted };
  }

  duplicate = quotationDuplicateService.duplicate.bind(quotationDuplicateService);
  submitForApproval = quotationApprovalService.submitForApproval.bind(
    quotationApprovalService,
  );
  approve = quotationApprovalService.approve.bind(quotationApprovalService);
  reject = quotationApprovalService.reject.bind(quotationApprovalService);
  sendEmail = quotationEmailService.sendQuotationEmail.bind(quotationEmailService);
  getComments = quotationWorkflowService.listComments.bind(quotationWorkflowService);
  addComment = quotationWorkflowService.addComment.bind(quotationWorkflowService);
  getAttachments = quotationWorkflowService.listAttachments.bind(
    quotationWorkflowService,
  );
  addAttachment = quotationWorkflowService.addAttachment.bind(
    quotationWorkflowService,
  );
  deleteAttachment = quotationWorkflowService.deleteAttachment.bind(
    quotationWorkflowService,
  );
  getHistory = quotationWorkflowService.getStatusHistory.bind(
    quotationWorkflowService,
  );
  autoExpireQuotations = quotationWorkflowService.autoExpireQuotations.bind(
    quotationWorkflowService,
  );

  async reviseQuotation(
    id: string,
    actor: JWTPayload,
    actorType: ActorType = ActorType.USER,
    ip?: string,
  ) {
    const existing = await prisma.quotation.findFirst({
      where: { id, isDeleted: false },
      include: {
        lineItems: { orderBy: { sortOrder: "asc" } },
        buybacks: { orderBy: { sortOrder: "asc" } },
      },
    });
    if (!existing) {
      throw new AppError("Quotation not found", 404);
    }
    if (actor.role === "SUPER_ADMIN") {
      await assertUserCanAccessBranch(actor, existing.branchId);
    } else {
      await assertActorCanAccessCustomer(actor, existing.customerId);
    }

    const revised = await prisma.$transaction(async (tx) => {
      const quoteNo = await generateQuoteNo(tx);
      const createdRevision = await tx.quotation.create({
        data: {
          quoteNo,
          customerId: existing.customerId,
          branchId: existing.branchId,
          status: QuotationStatus.DRAFT,
          revisedFromId: existing.id,
          issueDate: existing.issueDate,
          validUntil: existing.validUntil,
          subtotal: existing.subtotal,
          discountTotal: existing.discountTotal,
          cgstAmount: existing.cgstAmount,
          sgstAmount: existing.sgstAmount,
          igstAmount: existing.igstAmount,
          taxTotal: existing.taxTotal,
          grandTotal: existing.grandTotal,
          buybackTotal: existing.buybackTotal,
          payableAmount: existing.payableAmount,
          placeOfSupply: existing.placeOfSupply,
          isInterState: existing.isInterState,
          gstEnabled: existing.gstEnabled,
          showSkuHsn: existing.showSkuHsn,
          showUom: existing.showUom,
          showDiscount: existing.showDiscount,
          pricingMode: existing.pricingMode,
          combinedProductTotal: existing.combinedProductTotal,
          companyGstState: existing.companyGstState,
          companyGstin: existing.companyGstin,
          billingCompanyName: existing.billingCompanyName,
          billingContactName: existing.billingContactName,
          billingPhone: existing.billingPhone,
          billingAddress: existing.billingAddress,
          billingCity: existing.billingCity,
          billingState: existing.billingState,
          billingPincode: existing.billingPincode,
          billingGstNumber: existing.billingGstNumber,
          shippingSameAsBilling: existing.shippingSameAsBilling,
          shippingCompanyName: existing.shippingCompanyName,
          shippingContactName: existing.shippingContactName,
          shippingPhone: existing.shippingPhone,
          shippingAddress: existing.shippingAddress,
          shippingCity: existing.shippingCity,
          shippingState: existing.shippingState,
          shippingPincode: existing.shippingPincode,
          shippingGstNumber: existing.shippingGstNumber,
          terms: existing.terms,
          termsCategory: existing.termsCategory,
          notes: existing.notes,
          fromName: existing.fromName,
          fromTitle: existing.fromTitle,
          fromPhone: existing.fromPhone,
          fromEmail: existing.fromEmail,
          referenceNo: existing.referenceNo,
          currency: existing.currency,
          salespersonUserId: existing.salespersonUserId,
          createdByUserId: actor.role === "SUPER_ADMIN" ? actor.id : null,
          createdByTechId: actor.role === "TECHNICIAN" ? actor.id : null,
          createdByActorName: actor.name,
          lineItems: {
            create: existing.lineItems.map((li) => ({
              sortOrder: li.sortOrder,
              lineType: li.lineType,
              productId: li.productId,
              description: li.description,
              hsnSac: li.hsnSac,
              uom: li.uom,
              quantity: li.quantity,
              unitPrice: li.unitPrice,
              purchasePrice: li.purchasePrice,
              discountPercent: li.discountPercent,
              taxableAmount: li.taxableAmount,
              gstRate: li.gstRate,
              cgst: li.cgst,
              sgst: li.sgst,
              igst: li.igst,
              lineTotal: li.lineTotal,
              internalNote: li.internalNote,
              warrantyNotes: li.warrantyNotes,
            })),
          },
          buybacks: {
            create: existing.buybacks.map((b) => ({
              sortOrder: b.sortOrder,
              productId: b.productId,
              productName: b.productName,
              sku: b.sku,
              quantity: b.quantity,
              totalCost: b.totalCost,
              remarks: b.remarks,
            })),
          },
        },
        include: quotationInclude,
      });

      await captureQuotationVersionInTx(tx, {
        quotationId: createdRevision.id,
        changeType: QuotationVersionChangeType.REVISE,
        snapshot: buildQuotationSnapshot(createdRevision),
        summary: `Revised from ${existing.quoteNo}`,
        actorUserId: actor.role === "SUPER_ADMIN" ? actor.id : null,
        actorTechId: actor.role === "TECHNICIAN" ? actor.id : null,
        actorName: actor.name,
      });

      return createdRevision;
    });

    await AuditService.log({
      ...auditPerformerFields(actor, actorType),
      actorName: actor.name,
      actorType,
      action: AuditAction.QUOTATION_CREATED,
      entityType: "Quotation",
      entityId: revised.id,
      ipAddress: ip,
    });

    return mapQuotation(revised);
  }

  async updateBuybackCollection(
    quotationId: string,
    buybackId: string,
    collectionStatus: "PENDING" | "COLLECTED",
    actor: JWTPayload,
    actorType: ActorType = ActorType.USER,
    ip?: string,
  ) {
    const item = await prisma.quotationBuybackItem.findFirst({
      where: { id: buybackId, quotationId },
      include: {
        quotation: { select: { id: true, branchId: true, customerId: true, isDeleted: true } },
      },
    });
    if (!item || item.quotation.isDeleted) {
      throw new AppError("Buyback item not found", 404);
    }
    if (actor.role === "SUPER_ADMIN") {
      await assertUserCanAccessBranch(actor, item.quotation.branchId);
    } else {
      await assertActorCanAccessCustomer(actor, item.quotation.customerId);
    }

    const isCollected = collectionStatus === "COLLECTED";
    const fromStatus = item.collectionStatus;
    const updated = await prisma.$transaction(async (tx) => {
      const next = await tx.quotationBuybackItem.update({
        where: { id: buybackId },
        data: {
          collectionStatus,
          collectedAt: isCollected ? new Date() : null,
          collectedByUserId: isCollected && actor.role === "SUPER_ADMIN" ? actor.id : null,
          collectedByTechId: isCollected && actor.role === "TECHNICIAN" ? actor.id : null,
        },
        include: {
          product: { select: { id: true, name: true, sku: true } },
          collectedByUser: { select: { id: true, name: true } },
        },
      });

      if (fromStatus !== collectionStatus) {
        await tx.quotationBuybackEvent.create({
          data: {
            quotationId,
            buybackItemId: buybackId,
            productName: next.productName,
            fromStatus,
            toStatus: collectionStatus,
            actorUserId: actor.role === "SUPER_ADMIN" ? actor.id : null,
            actorTechId: actor.role === "TECHNICIAN" ? actor.id : null,
            actorName: actor.name,
            isBaseline: false,
          },
        });
      }

      return next;
    });

    await AuditService.log({
      ...auditPerformerFields(actor, actorType),
      actorName: actor.name,
      actorType,
      action: AuditAction.QUOTATION_UPDATED,
      entityType: "QuotationBuybackItem",
      entityId: buybackId,
      ipAddress: ip,
    });

    return updated;
  }

  async getTimeline(quotationId: string, actor: JWTPayload) {
    await this.getById(quotationId, actor);
    const [versions, statusHistory, buybackEvents] = await Promise.all([
      prisma.quotationVersion.findMany({
        where: { quotationId },
        orderBy: { versionNumber: "desc" },
        select: {
          id: true,
          versionNumber: true,
          changeType: true,
          summary: true,
          changedByName: true,
          createdAt: true,
        },
      }),
      prisma.quotationStatusHistory.findMany({
        where: { quotationId },
        orderBy: { createdAt: "desc" },
        select: {
          id: true,
          fromStatus: true,
          toStatus: true,
          note: true,
          changedByName: true,
          createdAt: true,
        },
      }),
      prisma.quotationBuybackEvent.findMany({
        where: { quotationId },
        orderBy: { createdAt: "desc" },
        select: {
          id: true,
          buybackItemId: true,
          productName: true,
          fromStatus: true,
          toStatus: true,
          isBaseline: true,
          actorName: true,
          createdAt: true,
        },
      }),
    ]);

    return buildQuotationTimeline({ versions, statusHistory, buybackEvents });
  }

  async getVersionSnapshot(
    quotationId: string,
    versionId: string,
    actor: JWTPayload,
  ) {
    await this.getById(quotationId, actor);
    const version = await prisma.quotationVersion.findFirst({
      where: { id: versionId, quotationId },
      select: {
        id: true,
        quotationId: true,
        versionNumber: true,
        changeType: true,
        summary: true,
        snapshot: true,
        changedByName: true,
        createdAt: true,
      },
    });
    if (!version) {
      throw new AppError("Quotation version not found", 404);
    }

    const perms = await loadQuotationPermsForActor(actor);
    const canEdit = hasQuotationPermission(perms, "edit");
    const snapshot = redactQuotationSnapshot(
      version.snapshot as unknown as QuotationSnapshot,
      canEdit,
    );

    return {
      ...version,
      snapshot,
    };
  }
}

export default new QuotationService();
