import {
  AuditAction,
  ActorType,
  PurchaseEnquiryStatus,
  QuotationStatus,
} from "@prisma/client.ts";
import type { Prisma } from "@prisma/client.ts";
import { AppError } from "@/middlewares/error.middleware.mts";
import AuditService from "@/utils/audit.service.mts";
import { generateEnquiryNo } from "@/utils/generateEntityNo.mts";

type Tx = Prisma.TransactionClient;

export async function findEnquiryForQuotation(
  tx: Tx,
  quotationId: string,
): Promise<{ id: string; enqNo: string } | null> {
  return tx.purchaseEnquiry.findFirst({
    where: { sourceQuotationId: quotationId, isDeleted: false },
    select: { id: true, enqNo: true },
  });
}

export async function createDraftEnquiryFromQuotationInTx(
  tx: Tx,
  quotationId: string,
  actor: { id: string; name: string },
): Promise<{ id: string; enqNo: string }> {
  const existing = await findEnquiryForQuotation(tx, quotationId);
  if (existing) return existing;

  const quotation = await tx.quotation.findFirst({
    where: { id: quotationId, isDeleted: false },
    include: {
      lineItems: { orderBy: { sortOrder: "asc" } },
      customer: { select: { companyName: true } },
    },
  });
  if (!quotation) throw new AppError("Quotation not found", 404);

  if (
    quotation.status !== QuotationStatus.SENT &&
    quotation.status !== QuotationStatus.ACCEPTED
  ) {
    throw new AppError(
      "Only completed or accepted quotations can generate a purchase enquiry",
      400,
    );
  }

  const productLines = quotation.lineItems.filter(
    (line) => line.lineType === "PRODUCT",
  );
  if (!productLines.length) {
    throw new AppError(
      "Quotation has no product line items to copy into a purchase enquiry",
      400,
    );
  }

  const enqNo = await generateEnquiryNo(tx);
  const created = await tx.purchaseEnquiry.create({
    data: {
      enqNo,
      branchId: quotation.branchId,
      sourceQuotationId: quotation.id,
      status: PurchaseEnquiryStatus.DRAFT,
      subject: `Purchase inquiry from ${quotation.quoteNo}`,
      notes: quotation.customer?.companyName
        ? `From sales quote ${quotation.quoteNo} (${quotation.customer.companyName})`
        : `From sales quote ${quotation.quoteNo}`,
      issueDate: quotation.issueDate,
      validUntil: quotation.validUntil,
      createdByUserId: actor.id,
      lineItems: {
        create: productLines.map((line, idx) => ({
          sortOrder: line.sortOrder ?? idx,
          productId: line.productId,
          description: line.description,
          sku: line.sku?.trim() || null,
          hsnSac: line.hsnSac?.trim() || null,
          uom: line.uom,
          quantity: line.quantity,
          notes: null,
        })),
      },
    },
    select: { id: true, enqNo: true },
  });

  void AuditService.log({
    action: AuditAction.PURCHASE_ENQUIRY_CREATED,
    entityType: "PurchaseEnquiry",
    entityId: created.id,
    actorName: actor.name,
    actorType: ActorType.USER,
    performedByUserId: actor.id,
    detail: {
      enqNo: created.enqNo,
      sourceQuotationId: quotation.id,
      quoteNo: quotation.quoteNo,
    },
  }).catch((err) =>
    console.error("[audit] PURCHASE_ENQUIRY_FROM_QUOTATION failed:", err),
  );

  return created;
}
