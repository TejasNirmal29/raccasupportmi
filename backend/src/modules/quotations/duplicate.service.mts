import { AuditAction, ActorType, QuotationStatus } from "@prisma/client.ts";
import { prisma } from "@/lib/prisma.mts";
import { AppError } from "@/middlewares/error.middleware.mts";
import AuditService, {
  auditPerformerFields,
} from "@/utils/audit.service.mts";
import { generateQuoteNo } from "@/utils/generateEntityNo.mts";
import type { JWTPayload } from "@/lib/jwt.mts";
import { assertUserCanAccessBranch } from "@/lib/branch-scope.mts";
import quotationRepository, {
  quotationInclude,
  mapQuotation,
} from "./repository.mts";
import type { IQuotation } from "./interface.mts";
import workflowService from "./workflow.service.mts";
import { computeQuotationTotals } from "./gst.mts";
import quotationSettingsService from "./settings.service.mts";
import { resolveQuotationGstRegistration } from "./gst-registration.mts";

class QuotationDuplicateService {
  async duplicate(
    id: string,
    actor: JWTPayload,
    actorType: ActorType,
    ip?: string,
  ): Promise<IQuotation> {
    const source = await quotationRepository.findById(id);
    if (!source) throw new AppError("Quotation not found", 404);
    if (
      actor.role === "TECHNICIAN" &&
      source.createdByTechId !== actor.id
    ) {
      throw new AppError("Quotation not found", 404);
    }
    if (!source.branchId) {
      throw new AppError("Quotation has no branch assigned", 500);
    }
    await assertUserCanAccessBranch(actor, source.branchId);

    const settings = await quotationSettingsService.getOrCreate();
    const gstEnabled = source.gstEnabled !== false;
    const branch = await prisma.branch.findUnique({
      where: { id: source.branchId },
      select: { gstin: true, state: true },
    });
    const { companyGstState, companyGstin } = gstEnabled
      ? resolveQuotationGstRegistration(branch, settings)
      : { companyGstState: null, companyGstin: null };
    const showSkuHsn = source.showSkuHsn === true;
    const showUom = source.showUom !== false;
    const showDiscount = source.showDiscount === true;
    if (gstEnabled && !companyGstState?.trim()) {
      throw new AppError(
        "Company GST state is not configured. Set it in Quotation Settings before duplicating GST quotations.",
        400,
      );
    }

    const totals = computeQuotationTotals(
      source.lineItems.map((li) => ({
        lineType: "PRODUCT" as const,
        description: li.description,
        sku: li.sku,
        uom: li.uom,
        hsnSac: li.hsnSac,
        quantity: li.quantity,
        unitPrice: li.unitPrice,
        purchasePrice: li.purchasePrice,
        discountPercent: showDiscount ? li.discountPercent : 0,
        gstRate: gstEnabled ? li.gstRate : 0,
        warrantyMonths: li.warrantyMonths,
        warrantyNotes: li.warrantyNotes,
        internalNote: li.internalNote,
        productId: li.productId,
      })),
      {
        companyGstState: gstEnabled ? companyGstState : null,
        customerGstNumber: source.billingGstNumber,
        placeOfSupply: source.placeOfSupply ?? source.billingState,
        gstEnabled,
      },
    );

    const issueDate = new Date();
    issueDate.setHours(0, 0, 0, 0);
    const validUntil = new Date(issueDate);
    validUntil.setDate(
      validUntil.getDate() + (Number(settings.defaultValidityDays) || 7),
    );

    const created = await prisma.$transaction(async (tx) => {
      const quoteNo = await generateQuoteNo(tx);
      return tx.quotation.create({
        data: {
          quoteNo,
          customerId: source.customerId,
          status: QuotationStatus.DRAFT,
          issueDate,
          validUntil,
          subtotal: totals.subtotal,
          discountTotal: totals.discountTotal,
          cgstAmount: totals.cgstAmount,
          sgstAmount: totals.sgstAmount,
          igstAmount: totals.igstAmount,
          taxTotal: totals.taxTotal,
          grandTotal: totals.grandTotal,
          placeOfSupply: source.placeOfSupply ?? source.billingState,
          isInterState: totals.isInterState,
          gstEnabled,
          showSkuHsn,
          showUom,
          showDiscount,
          companyGstState: gstEnabled ? companyGstState : null,
          companyGstin: gstEnabled ? companyGstin : null,
          billingCompanyName: source.billingCompanyName,
          billingContactName: source.billingContactName,
          billingPhone: source.billingPhone,
          billingAddress: source.billingAddress,
          billingCity: source.billingCity,
          billingState: source.billingState,
          billingPincode: source.billingPincode,
          billingGstNumber: source.billingGstNumber,
          shippingSameAsBilling: source.shippingSameAsBilling,
          shippingCompanyName: source.shippingCompanyName,
          shippingContactName: source.shippingContactName,
          shippingPhone: source.shippingPhone,
          shippingAddress: source.shippingAddress,
          shippingCity: source.shippingCity,
          shippingState: source.shippingState,
          shippingPincode: source.shippingPincode,
          shippingGstNumber: source.shippingGstNumber,
          terms: source.terms,
          termsCategory: source.termsCategory ?? "GENERAL",
          notes: source.notes,
          fromName: source.fromName,
          fromTitle: source.fromTitle,
          fromPhone: source.fromPhone,
          fromEmail: source.fromEmail,
          referenceNo: source.referenceNo,
          currency: source.currency,
          salespersonUserId: source.salespersonUserId,
          branchId: source.branchId,
          createdByUserId: actor.role === "SUPER_ADMIN" ? actor.id : null,
          createdByTechId: actor.role === "TECHNICIAN" ? actor.id : null,
          createdByActorName: actor.name,
          lineItems: {
            create: totals.lineItems.map((li) => ({
              sortOrder: li.sortOrder,
              lineType: (li.lineType as "PRODUCT" | "CONFIG") || "PRODUCT",
              productId: li.productId ?? null,
              description: li.description,
              sku: li.sku?.trim() || null,
              uom: li.uom ?? null,
              hsnSac: li.hsnSac?.trim() || null,
              quantity: li.quantity,
              unitPrice: li.unitPrice,
              purchasePrice:
                li.purchasePrice != null && Number.isFinite(Number(li.purchasePrice))
                  ? Number(li.purchasePrice)
                  : null,
              discountPercent: li.discountPercent ?? 0,
              taxableAmount: li.taxableAmount,
              gstRate: li.gstRate,
              cgst: li.cgst,
              sgst: li.sgst,
              igst: li.igst,
              lineTotal: li.lineTotal,
              warrantyMonths: li.warrantyMonths ?? null,
              warrantyNotes: li.warrantyNotes ?? null,
              internalNote: li.internalNote?.trim?.()
                ? li.internalNote.trim()
                : li.internalNote ?? null,
            })),
          },
        },
        include: quotationInclude,
      });
    });

    await workflowService.recordStatusChange({
      quotationId: created.id,
      fromStatus: null,
      toStatus: QuotationStatus.DRAFT,
      changedByUserId: actor.id,
      changedByName: actor.name,
      note: `Duplicated from ${source.quoteNo}`,
    });

    await AuditService.log({
      action: AuditAction.QUOTATION_DUPLICATED,
      actorType,
      ...auditPerformerFields(actor, actorType),
      actorName: actor.name,
      entityType: "Quotation",
      entityId: created.id,
      detail: { sourceQuoteNo: source.quoteNo, quoteNo: created.quoteNo },
      ipAddress: ip,
    });

    return mapQuotation(created);
  }
}

export default new QuotationDuplicateService();
