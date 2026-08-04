import { AuditAction, ActorType, QuotationStatus } from "@prisma/client.ts";
import { prisma } from "@/lib/prisma.mts";
import { AppError } from "@/middlewares/error.middleware.mts";
import AuditService, {
  auditPerformerFields,
} from "@/utils/audit.service.mts";
import { generateSalesOrderNo } from "@/utils/generateEntityNo.mts";
import type { JWTPayload } from "@/lib/jwt.mts";
import { cancelPendingApprovals } from "./approval.service.mts";
import quotationRepository from "./repository.mts";
import workflowService from "./workflow.service.mts";

export interface SalesOrderResult {
  id: string;
  orderNo: string;
  quotationId: string | null;
  customerId: string;
  status: string;
  orderDate: Date;
  grandTotal: number;
  currency: string | null;
  lineItems: {
    id: string;
    sortOrder: number;
    description: string;
    quantity: number;
    unitPrice: number;
    lineTotal: number;
  }[];
  createdAt: Date;
}

function dec(v: { toNumber?: () => number } | number | null | undefined): number {
  if (v == null) return 0;
  if (typeof v === "number") return v;
  return Number(v);
}

class QuotationSalesOrderService {
  async convertToSalesOrder(
    quotationId: string,
    actor: JWTPayload,
    actorType: ActorType,
    ip?: string,
  ): Promise<SalesOrderResult> {
    const quotation = await quotationRepository.findById(quotationId);
    if (!quotation) throw new AppError("Quotation not found", 404);

    if (
      actor.role === "TECHNICIAN" &&
      quotation.createdByTechId !== actor.id
    ) {
      throw new AppError("Quotation not found", 404);
    }

    if (quotation.status === QuotationStatus.CONVERTED) {
      throw new AppError("Quotation is already converted to a sales order", 409);
    }

    if (quotation.status !== QuotationStatus.ACCEPTED) {
      throw new AppError(
        "Only accepted quotations can be converted to a sales order",
        400,
      );
    }

    if (!quotation.lineItems?.length) {
      throw new AppError(
        "At least one line item is required to convert to a sales order",
        400,
      );
    }

    const existingOrder = await prisma.salesOrder.findUnique({
      where: { quotationId },
    });
    if (existingOrder) {
      throw new AppError("Sales order already exists for this quotation", 409);
    }

    const fromStatus = quotation.status;

    const order = await prisma.$transaction(async (tx) => {
      const locked = await tx.quotation.findFirst({
        where: { id: quotationId, isDeleted: false },
        select: { status: true },
      });
      if (!locked || locked.status !== QuotationStatus.ACCEPTED) {
        throw new AppError(
          "Only accepted quotations can be converted to a sales order",
          400,
        );
      }

      const orderNo = await generateSalesOrderNo(tx);

      const created = await tx.salesOrder.create({
        data: {
          orderNo,
          quotationId,
          customerId: quotation.customerId,
          orderDate: new Date(),
          grandTotal: quotation.grandTotal,
          currency: quotation.currency ?? "INR",
          lineItems: {
            create: quotation.lineItems.map((li, idx) => ({
              sortOrder: li.sortOrder ?? idx,
              description: li.description,
              quantity: li.quantity,
              unitPrice: li.unitPrice,
              lineTotal: li.lineTotal,
            })),
          },
        },
        include: { lineItems: { orderBy: { sortOrder: "asc" } } },
      });

      await tx.quotation.update({
        where: { id: quotationId },
        data: { status: QuotationStatus.CONVERTED },
      });

      await cancelPendingApprovals(
        quotationId,
        "Cancelled due to conversion to sales order",
        tx,
      );

      return created;
    });

    await workflowService.recordStatusChange({
      quotationId,
      fromStatus,
      toStatus: QuotationStatus.CONVERTED,
      changedByUserId: actor.id,
      changedByName: actor.name,
      note: `Converted to ${order.orderNo}`,
    });

    await AuditService.log({
      action: AuditAction.QUOTATION_CONVERTED,
      actorType,
      ...auditPerformerFields(actor, actorType),
      actorName: actor.name,
      entityType: "Quotation",
      entityId: quotationId,
      detail: { quoteNo: quotation.quoteNo, orderNo: order.orderNo },
      ipAddress: ip,
    });

    return {
      id: order.id,
      orderNo: order.orderNo,
      quotationId: order.quotationId,
      customerId: order.customerId,
      status: order.status,
      orderDate: order.orderDate,
      grandTotal: dec(order.grandTotal),
      currency: order.currency,
      lineItems: order.lineItems.map((li) => ({
        id: li.id,
        sortOrder: li.sortOrder,
        description: li.description,
        quantity: dec(li.quantity),
        unitPrice: dec(li.unitPrice),
        lineTotal: dec(li.lineTotal),
      })),
      createdAt: order.createdAt,
    };
  }
}

export default new QuotationSalesOrderService();
