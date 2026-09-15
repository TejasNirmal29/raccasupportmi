import {
  AuditAction,
  ActorType,
  QuotationApprovalStatus,
  QuotationStatus,
} from "@prisma/client.ts";
import { prisma } from "@/lib/prisma.mts";
import { AppError } from "@/middlewares/error.middleware.mts";
import AuditService, {
  auditPerformerFields,
} from "@/utils/audit.service.mts";
import type { JWTPayload } from "@/lib/jwt.mts";
import { assertUserCanAccessBranch } from "@/lib/branch-scope.mts";
import quotationRepository, { mapQuotation, quotationInclude } from "./repository.mts";
import { createDraftEnquiryFromQuotationInTx } from "../purchase-enquiries/from-quotation.mts";
import type { IQuotation } from "./interface.mts";
import workflowService from "./workflow.service.mts";
import { resolveCompletionFollowUpFields } from "./follow-up-schedule.mts";

/** Statuses from which approval endpoints may resolve a pending request. */
const APPROVAL_ELIGIBLE: QuotationStatus[] = [
  QuotationStatus.DRAFT,
  QuotationStatus.SENT,
];

/** Cancel open PENDING approvals (e.g. after status change via PATCH / expire / convert). */
export async function cancelPendingApprovals(
  quotationId: string,
  note = "Cancelled due to quotation status change",
  tx?: Parameters<Parameters<typeof prisma.$transaction>[0]>[0],
): Promise<number> {
  const client = tx ?? prisma;
  const result = await client.quotationApproval.updateMany({
    where: {
      quotationId,
      status: QuotationApprovalStatus.PENDING,
    },
    data: {
      status: QuotationApprovalStatus.REJECTED,
      notes: note,
      resolvedAt: new Date(),
    },
  });
  return result.count;
}

class QuotationApprovalService {
  private async ensureQuotation(
    id: string,
    actor?: JWTPayload,
  ): Promise<IQuotation> {
    const q = await quotationRepository.findById(id);
    if (!q) throw new AppError("Quotation not found", 404);
    if (
      actor?.role === "TECHNICIAN" &&
      q.createdByTechId !== actor.id
    ) {
      throw new AppError("Quotation not found", 404);
    }
    if (actor) {
      if (!q.branchId) {
        throw new AppError("Quotation has no branch assigned", 500);
      }
      await assertUserCanAccessBranch(actor, q.branchId);
    }
    return q;
  }

  async submitForApproval(
    id: string,
    actor: JWTPayload,
    actorType: ActorType,
    notes?: string | null,
    ip?: string,
  ): Promise<IQuotation> {
    const existing = await this.ensureQuotation(id, actor);

    if (existing.status !== QuotationStatus.DRAFT) {
      throw new AppError("Only draft quotations can be submitted for approval", 400);
    }

    if (!existing.lineItems?.length) {
      throw new AppError(
        "Add at least one line item before submitting for approval",
        400,
      );
    }

    const pending = await prisma.quotationApproval.findFirst({
      where: { quotationId: id, status: QuotationApprovalStatus.PENDING },
    });
    if (pending) {
      throw new AppError("Quotation already has a pending approval request", 409);
    }

    await prisma.quotationApproval.create({
      data: {
        quotationId: id,
        status: QuotationApprovalStatus.PENDING,
        // User FK only — technicians must not write their id into requestedByUserId.
        requestedByUserId:
          actor.role === "SUPER_ADMIN" ? actor.id : null,
        notes:
          notes?.trim() ||
          (actor.role === "TECHNICIAN"
            ? `Requested by technician ${actor.name}`
            : null),
      },
    });

    const updated = await prisma.quotation.findFirst({
      where: { id },
      include: quotationInclude,
    });

    await AuditService.log({
      action: AuditAction.QUOTATION_UPDATED,
      actorType,
      ...auditPerformerFields(actor, actorType),
      actorName: actor.name,
      entityType: "Quotation",
      entityId: id,
      detail: { action: "submit_for_approval", quoteNo: existing.quoteNo },
      ipAddress: ip,
    });

    return mapQuotation(updated!);
  }

  async approve(
    id: string,
    actor: JWTPayload,
    actorType: ActorType,
    notes?: string | null,
    ip?: string,
  ): Promise<IQuotation> {
    const existing = await this.ensureQuotation(id, actor);

    if (!APPROVAL_ELIGIBLE.includes(existing.status)) {
      throw new AppError(
        `Cannot approve a ${existing.status.toLowerCase()} quotation`,
        400,
      );
    }

    if (!existing.lineItems?.length) {
      throw new AppError(
        "Add at least one line item before approving",
        400,
      );
    }

    const pending = await prisma.quotationApproval.findFirst({
      where: { quotationId: id, status: QuotationApprovalStatus.PENDING },
      orderBy: { createdAt: "desc" },
    });

    const fromStatus = existing.status;
    // Align with status machine + convert: approval yields ACCEPTED.
    const toStatus = QuotationStatus.ACCEPTED;
    const completionFields = await resolveCompletionFollowUpFields(
      existing,
      toStatus,
    );

    const updated = await prisma.$transaction(async (tx) => {
      if (pending) {
        await tx.quotationApproval.update({
          where: { id: pending.id },
          data: {
            status: QuotationApprovalStatus.APPROVED,
            approvedByUserId: actor.id,
            notes: notes?.trim() || pending.notes,
            resolvedAt: new Date(),
          },
        });
        await tx.quotationApproval.updateMany({
          where: {
            quotationId: id,
            status: QuotationApprovalStatus.PENDING,
            id: { not: pending.id },
          },
          data: {
            status: QuotationApprovalStatus.REJECTED,
            notes: "Superseded by approval",
            resolvedAt: new Date(),
          },
        });
      } else {
        // Direct approve (no prior submit) — still records an approval row.
        await tx.quotationApproval.create({
          data: {
            quotationId: id,
            status: QuotationApprovalStatus.APPROVED,
            approvedByUserId: actor.id,
            notes: notes?.trim() || null,
            resolvedAt: new Date(),
          },
        });
      }

      const changed = await tx.quotation.updateMany({
        where: { id, status: { in: APPROVAL_ELIGIBLE } },
        data: {
          status: toStatus,
          approvedAt: new Date(),
          approvedByUserId: actor.id,
          ...completionFields,
        },
      });
      if (changed.count !== 1) {
        throw new AppError("Quotation was already resolved by another user", 409);
      }
      const updated = await tx.quotation.findFirstOrThrow({
        where: { id },
        include: quotationInclude,
      });

      if (toStatus === QuotationStatus.ACCEPTED) {
        await createDraftEnquiryFromQuotationInTx(tx, id, actor);
        return tx.quotation.findFirstOrThrow({
          where: { id },
          include: quotationInclude,
        });
      }

      return updated;
    });

    if (fromStatus !== toStatus) {
      await workflowService.recordStatusChange({
        quotationId: id,
        fromStatus,
        toStatus,
        changedByUserId: actor.id,
        changedByName: actor.name,
        note: notes?.trim() || "Approved",
      });
    }

    await AuditService.log({
      action: AuditAction.QUOTATION_APPROVED,
      actorType,
      ...auditPerformerFields(actor, actorType),
      actorName: actor.name,
      entityType: "Quotation",
      entityId: id,
      detail: { quoteNo: existing.quoteNo },
      ipAddress: ip,
    });

    return mapQuotation(updated);
  }

  async reject(
    id: string,
    actor: JWTPayload,
    actorType: ActorType,
    notes?: string | null,
    ip?: string,
  ): Promise<IQuotation> {
    const existing = await this.ensureQuotation(id, actor);

    if (!APPROVAL_ELIGIBLE.includes(existing.status)) {
      throw new AppError(
        `Cannot reject a ${existing.status.toLowerCase()} quotation`,
        400,
      );
    }

    const pending = await prisma.quotationApproval.findFirst({
      where: { quotationId: id, status: QuotationApprovalStatus.PENDING },
      orderBy: { createdAt: "desc" },
    });

    const fromStatus = existing.status;
    const toStatus = QuotationStatus.REJECTED;

    const updated = await prisma.$transaction(async (tx) => {
      if (pending) {
        await tx.quotationApproval.update({
          where: { id: pending.id },
          data: {
            status: QuotationApprovalStatus.REJECTED,
            approvedByUserId: actor.id,
            notes: notes?.trim() || pending.notes,
            resolvedAt: new Date(),
          },
        });
        await tx.quotationApproval.updateMany({
          where: {
            quotationId: id,
            status: QuotationApprovalStatus.PENDING,
            id: { not: pending.id },
          },
          data: {
            status: QuotationApprovalStatus.REJECTED,
            notes: "Superseded by rejection",
            resolvedAt: new Date(),
          },
        });
      } else {
        await tx.quotationApproval.create({
          data: {
            quotationId: id,
            status: QuotationApprovalStatus.REJECTED,
            approvedByUserId: actor.id,
            notes: notes?.trim() || null,
            resolvedAt: new Date(),
          },
        });
      }

      const changed = await tx.quotation.updateMany({
        where: { id, status: { in: APPROVAL_ELIGIBLE } },
        data: { status: toStatus },
      });
      if (changed.count !== 1) {
        throw new AppError("Quotation was already resolved by another user", 409);
      }
      return tx.quotation.findFirstOrThrow({
        where: { id },
        include: quotationInclude,
      });
    });

    if (fromStatus !== toStatus) {
      await workflowService.recordStatusChange({
        quotationId: id,
        fromStatus,
        toStatus,
        changedByUserId: actor.id,
        changedByName: actor.name,
        note: notes?.trim() || "Rejected",
      });
    }

    await AuditService.log({
      action: AuditAction.QUOTATION_REJECTED,
      actorType,
      ...auditPerformerFields(actor, actorType),
      actorName: actor.name,
      entityType: "Quotation",
      entityId: id,
      detail: { quoteNo: existing.quoteNo, notes: notes?.trim() || null },
      ipAddress: ip,
    });

    return mapQuotation(updated);
  }
}

export default new QuotationApprovalService();
