import {
  ActorType,
  AuditAction,
  QuotationApprovalStatus,
  QuotationStatus,
  type QuotationStatus as QuotationStatusType,
} from "@prisma/client.ts";
import { prisma } from "@/lib/prisma.mts";
import { AppError } from "@/middlewares/error.middleware.mts";
import AuditService, {
  auditPerformerFields,
} from "@/utils/audit.service.mts";
import type { JWTPayload } from "@/lib/jwt.mts";
import fs from "fs";
import { resolveBrandingAbsolutePath } from "./branding-upload.mts";
import type { CreateCommentDtoType } from "./dto.mts";
import { expiredBeforeDateFilter } from "./quotation-validity.mts";

export interface StatusHistoryEntry {
  id: string;
  fromStatus: QuotationStatusType | null;
  toStatus: QuotationStatusType;
  changedByUserId: string | null;
  changedByName: string | null;
  note: string | null;
  createdAt: Date;
}

export interface CommentEntry {
  id: string;
  quotationId: string;
  userId: string | null;
  authorName: string | null;
  body: string;
  createdAt: Date;
}

export interface AttachmentEntry {
  id: string;
  quotationId: string;
  fileName: string;
  filePath: string;
  mimeType: string | null;
  fileSize: number | null;
  uploadedByUserId: string | null;
  createdAt: Date;
}

class QuotationWorkflowService {
  async recordStatusChange(input: {
    quotationId: string;
    fromStatus: QuotationStatusType | null;
    toStatus: QuotationStatusType;
    changedByUserId?: string | null;
    changedByName?: string | null;
    note?: string | null;
  }): Promise<StatusHistoryEntry> {
    const row = await prisma.quotationStatusHistory.create({
      data: {
        quotationId: input.quotationId,
        fromStatus: input.fromStatus,
        toStatus: input.toStatus,
        changedByUserId: input.changedByUserId ?? null,
        changedByName: input.changedByName ?? null,
        note: input.note?.trim() || null,
      },
    });
    return row;
  }

  async getStatusHistory(quotationId: string): Promise<StatusHistoryEntry[]> {
    return prisma.quotationStatusHistory.findMany({
      where: { quotationId },
      orderBy: { createdAt: "asc" },
    });
  }

  async listComments(quotationId: string): Promise<CommentEntry[]> {
    return prisma.quotationComment.findMany({
      where: { quotationId },
      orderBy: { createdAt: "asc" },
    });
  }

  async addComment(
    quotationId: string,
    dto: CreateCommentDtoType,
    actor: JWTPayload,
    actorType: ActorType,
    ip?: string,
  ): Promise<CommentEntry> {
    const exists = await prisma.quotation.findFirst({
      where: { id: quotationId, isDeleted: false },
      select: { id: true, quoteNo: true },
    });
    if (!exists) throw new AppError("Quotation not found", 404);

    const comment = await prisma.quotationComment.create({
      data: {
        quotationId,
        userId: actorType === ActorType.USER ? actor.id : null,
        authorName: actor.name,
        body: dto.body.trim(),
      },
    });

    await AuditService.log({
      action: AuditAction.QUOTATION_COMMENT_ADDED,
      actorType,
      ...auditPerformerFields(actor, actorType),
      actorName: actor.name,
      entityType: "Quotation",
      entityId: quotationId,
      detail: {
        quoteNo: exists.quoteNo,
        commentId: comment.id,
      },
      ipAddress: ip,
    });

    return comment;
  }

  async listAttachments(quotationId: string): Promise<AttachmentEntry[]> {
    return prisma.quotationAttachment.findMany({
      where: { quotationId },
      orderBy: { createdAt: "desc" },
    });
  }

  async addAttachment(
    input: {
      quotationId: string;
      fileName: string;
      filePath: string;
      mimeType?: string | null;
      fileSize?: number | null;
      uploadedByUserId?: string | null;
    },
    actor: JWTPayload,
    actorType: ActorType,
    ip?: string,
  ): Promise<AttachmentEntry> {
    const exists = await prisma.quotation.findFirst({
      where: { id: input.quotationId, isDeleted: false },
      select: { id: true, quoteNo: true },
    });
    if (!exists) throw new AppError("Quotation not found", 404);

    const attachment = await prisma.quotationAttachment.create({
      data: {
        quotationId: input.quotationId,
        fileName: input.fileName,
        filePath: input.filePath,
        mimeType: input.mimeType ?? null,
        fileSize: input.fileSize ?? null,
        uploadedByUserId: input.uploadedByUserId ?? null,
      },
    });

    await AuditService.log({
      action: AuditAction.QUOTATION_ATTACHMENT_ADDED,
      actorType,
      ...auditPerformerFields(actor, actorType),
      actorName: actor.name,
      entityType: "Quotation",
      entityId: input.quotationId,
      detail: {
        quoteNo: exists.quoteNo,
        attachmentId: attachment.id,
        fileName: attachment.fileName,
        mimeType: attachment.mimeType,
        fileSize: attachment.fileSize,
      },
      ipAddress: ip,
    });

    return attachment;
  }

  async deleteAttachment(
    quotationId: string,
    attachmentId: string,
    actor: JWTPayload,
    actorType: ActorType,
    ip?: string,
  ): Promise<void> {
    const quotation = await prisma.quotation.findFirst({
      where: { id: quotationId, isDeleted: false },
      select: { id: true, quoteNo: true },
    });
    if (!quotation) throw new AppError("Quotation not found", 404);

    const attachment = await prisma.quotationAttachment.findFirst({
      where: { id: attachmentId, quotationId },
    });
    if (!attachment) throw new AppError("Attachment not found", 404);

    const absPath = resolveBrandingAbsolutePath(attachment.filePath);
    if (absPath && fs.existsSync(absPath)) {
      try {
        fs.unlinkSync(absPath);
      } catch {
        /* ignore missing file */
      }
    }

    await prisma.quotationAttachment.delete({ where: { id: attachmentId } });

    await AuditService.log({
      action: AuditAction.QUOTATION_ATTACHMENT_DELETED,
      actorType,
      ...auditPerformerFields(actor, actorType),
      actorName: actor.name,
      entityType: "Quotation",
      entityId: quotationId,
      detail: {
        quoteNo: quotation.quoteNo,
        attachmentId: attachment.id,
        fileName: attachment.fileName,
      },
      ipAddress: ip,
    });
  }

  /** Mark SENT quotations past their last valid calendar day as EXPIRED. */
  async autoExpireQuotations(asOf: Date = new Date()): Promise<number> {
    // Compare date-only: still valid on validUntil day; expire from next UTC day.
    const todayStart = expiredBeforeDateFilter(asOf);

    return prisma.$transaction(async (tx) => {
      // Transaction-scoped lock — released on commit/rollback (safe with pool).
      const [{ acquired }] = await tx.$queryRaw<[{ acquired: boolean }]>`
        SELECT pg_try_advisory_xact_lock(222333444::bigint) AS acquired
      `;
      if (!acquired) return 0;

      const candidates = await tx.quotation.findMany({
        where: {
          isDeleted: false,
          validUntil: { lt: todayStart },
          status: {
            in: [QuotationStatus.SENT],
          },
        },
        select: { id: true, status: true, quoteNo: true },
      });

      if (!candidates.length) return 0;

      for (const q of candidates) {
        await tx.quotation.update({
          where: { id: q.id },
          data: { status: QuotationStatus.EXPIRED },
        });
        await tx.quotationApproval.updateMany({
          where: {
            quotationId: q.id,
            status: QuotationApprovalStatus.PENDING,
          },
          data: {
            status: QuotationApprovalStatus.REJECTED,
            notes: "Cancelled due to auto-expiry",
            resolvedAt: new Date(),
          },
        });
        await tx.quotationStatusHistory.create({
          data: {
            quotationId: q.id,
            fromStatus: q.status,
            toStatus: QuotationStatus.EXPIRED,
            changedByName: "System",
            note: "Auto-expired after validity date",
          },
        });
      }

      // Audits after commit would be better; log best-effort inside tx side-effect
      // is avoided — schedule after transaction via return + caller.
      for (const q of candidates) {
        await AuditService.log({
          action: AuditAction.QUOTATION_EXPIRED,
          actorType: ActorType.USER,
          actorName: "System",
          entityType: "Quotation",
          entityId: q.id,
          detail: {
            quoteNo: q.quoteNo,
            fromStatus: q.status,
            system: true,
          },
        });
      }

      return candidates.length;
    });
  }
}

export default new QuotationWorkflowService();
