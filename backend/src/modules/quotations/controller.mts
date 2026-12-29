import { Request, Response } from "express";
import { ActorType } from "@prisma/client.ts";
import HttpResponse from "@/utils/response.mts";
import type { AuthRequest } from "@/middlewares/authMiddleware.mts";
import quotationService from "./service.mts";
import type {
  CreateQuotationDtoType,
  UpdateQuotationDtoType,
  QuotationListQueryDtoType,
  QuotationStatsQueryDtoType,
  IdParamDtoType,
  ProductSourcingNotesParamsDtoType,
  ProductSourcingNotesQueryDtoType,
  QuotationExcelExportQueryDtoType,
  QuotationPdfExportQueryDtoType,
  AttachmentIdParamDtoType,
  BulkStatusDtoType,
  BulkDeleteDtoType,
  CreateCommentDtoType,
  ApprovalNotesDtoType,
  CloseQuotationDtoType,
  RescheduleFollowUpDtoType,
  SendEmailDtoType,
} from "./dto.mts";
import type { UpdateQuotationSettingsDtoType } from "./settings.dto.mts";
import type { BrandingSlot } from "./branding-upload.mts";
import { toPublicQuotationSettings } from "./settings.service.mts";
import { attachmentContentDisposition } from "@/lib/export-filename.mts";

function actorType(req: Request): ActorType {
  return (req as AuthRequest).user.role === "TECHNICIAN"
    ? ActorType.TECHNICIAN
    : ActorType.USER;
}

function sendDownload(
  res: Response,
  buffer: Buffer,
  filename: string,
  contentType: string,
) {
  res.setHeader("Content-Type", contentType);
  res.setHeader(
    "Content-Disposition",
    attachmentContentDisposition(filename),
  );
  res.setHeader("Content-Length", buffer.length);
  res.setHeader("Cache-Control", "no-store");
  res.status(200).send(buffer);
}

class QuotationController {
  getAll = async (req: Request, res: Response): Promise<void> => {
    const data = await quotationService.getAll(
      req.parsedQuery as QuotationListQueryDtoType,
      (req as AuthRequest).user,
    );
    HttpResponse.ok(res, data, "Quotations fetched");
  };

  getStats = async (req: Request, res: Response): Promise<void> => {
    const data = await quotationService.getStats(
      req.parsedQuery as QuotationStatsQueryDtoType,
      (req as AuthRequest).user,
    );
    HttpResponse.ok(res, data, "Quotation stats fetched");
  };

  getById = async (req: Request, res: Response): Promise<void> => {
    const data = await quotationService.getById(
      (req.parsedParams as IdParamDtoType).id,
      (req as AuthRequest).user,
    );
    HttpResponse.ok(res, data, "Quotation fetched");
  };

  getProductSourcingNotes = async (
    req: Request,
    res: Response,
  ): Promise<void> => {
    const { productId } = req.parsedParams as ProductSourcingNotesParamsDtoType;
    const query = req.parsedQuery as ProductSourcingNotesQueryDtoType;
    const data = await quotationService.getProductSourcingNotes(
      productId,
      query,
      (req as AuthRequest).user,
    );
    res.setHeader("Cache-Control", "private, no-store");
    HttpResponse.ok(res, data, "Product sourcing notes fetched");
  };

  getSettings = async (_req: Request, res: Response): Promise<void> => {
    res.setHeader("Cache-Control", "private, no-store");
    const data = await quotationService.getSettings();
    HttpResponse.ok(res, toPublicQuotationSettings(data), "Quotation settings fetched");
  };

  updateSettings = async (req: Request, res: Response): Promise<void> => {
    const data = await quotationService.updateSettings(
      req.body as UpdateQuotationSettingsDtoType,
      (req as AuthRequest).user,
      actorType(req),
      req.ip,
    );
    HttpResponse.ok(res, toPublicQuotationSettings(data), "Quotation settings updated");
  };

  uploadBranding = async (req: Request, res: Response): Promise<void> => {
    const reqWithBranding = req as Request & {
      brandingPath?: string;
      brandingSlot?: BrandingSlot;
    };
    const data = await quotationService.uploadBranding(
      reqWithBranding.brandingSlot!,
      reqWithBranding.brandingPath!,
      (req as AuthRequest).user,
      actorType(req),
      req.ip,
    );
    HttpResponse.ok(res, toPublicQuotationSettings(data), "Branding asset uploaded");
  };

  removeBranding = async (req: Request, res: Response): Promise<void> => {
    const slot = String(req.params.slot) as BrandingSlot;
    const data = await quotationService.removeBranding(
      slot,
      (req as AuthRequest).user,
      actorType(req),
      req.ip,
    );
    HttpResponse.ok(res, toPublicQuotationSettings(data), "Branding asset removed");
  };

  previewPdf = async (req: Request, res: Response): Promise<void> => {
    const query = req.parsedQuery as QuotationPdfExportQueryDtoType;
    const { buffer, filename } = await quotationService.previewPdf(query.documentType);
    sendDownload(res, buffer, filename, "application/pdf");
  };

  create = async (req: Request, res: Response): Promise<void> => {
    const data = await quotationService.create(
      req.body as CreateQuotationDtoType,
      (req as AuthRequest).user,
      actorType(req),
      req.ip,
    );
    HttpResponse.created(res, data, "Quotation created");
  };

  update = async (req: Request, res: Response): Promise<void> => {
    const data = await quotationService.update(
      (req.parsedParams as IdParamDtoType).id,
      req.body as UpdateQuotationDtoType,
      (req as AuthRequest).user,
      actorType(req),
      req.ip,
    );
    HttpResponse.ok(res, data, "Quotation updated");
  };

  rescheduleFollowUp = async (req: Request, res: Response): Promise<void> => {
    const data = await quotationService.rescheduleFollowUp(
      (req.parsedParams as IdParamDtoType).id,
      req.body as RescheduleFollowUpDtoType,
      (req as AuthRequest).user,
      actorType(req),
      req.ip,
    );
    HttpResponse.ok(res, data, "Follow-up rescheduled");
  };

  closeFromFollowUp = async (req: Request, res: Response): Promise<void> => {
    const data = await quotationService.closeFromFollowUp(
      (req.parsedParams as IdParamDtoType).id,
      req.body as CloseQuotationDtoType,
      (req as AuthRequest).user,
      actorType(req),
      req.ip,
    );
    HttpResponse.ok(res, data, "Quotation closed");
  };

  delete = async (req: Request, res: Response): Promise<void> => {
    await quotationService.delete(
      (req.parsedParams as IdParamDtoType).id,
      (req as AuthRequest).user,
      actorType(req),
      req.ip,
    );
    HttpResponse.ok(res, null, "Quotation deleted");
  };

  bulkStatus = async (req: Request, res: Response): Promise<void> => {
    const data = await quotationService.bulkUpdateStatus(
      req.body as BulkStatusDtoType,
      (req as AuthRequest).user,
      actorType(req),
      req.ip,
    );
    HttpResponse.ok(res, data, "Bulk status update completed");
  };

  bulkDelete = async (req: Request, res: Response): Promise<void> => {
    const data = await quotationService.bulkDelete(
      req.body as BulkDeleteDtoType,
      (req as AuthRequest).user,
      actorType(req),
      req.ip,
    );
    HttpResponse.ok(res, data, "Bulk delete completed");
  };

  exportPdf = async (req: Request, res: Response): Promise<void> => {
    const { buffer, filename } = await quotationService.exportPdf(
      (req.parsedParams as IdParamDtoType).id,
      (req as AuthRequest).user,
      actorType(req),
      req.ip,
      (req.parsedQuery as QuotationPdfExportQueryDtoType).documentType,
    );
    sendDownload(res, buffer, filename, "application/pdf");
  };

  exportExcel = async (req: Request, res: Response): Promise<void> => {
    const { buffer, filename } = await quotationService.exportExcel(
      (req.parsedParams as IdParamDtoType).id,
      (req as AuthRequest).user,
      actorType(req),
      req.ip,
      req.parsedQuery as QuotationExcelExportQueryDtoType,
    );
    sendDownload(
      res,
      buffer,
      filename,
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    );
  };

  exportProductsExcel = async (req: Request, res: Response): Promise<void> => {
    const { buffer, filename } = await quotationService.exportProductsExcel(
      (req.parsedParams as IdParamDtoType).id,
      (req as AuthRequest).user,
      actorType(req),
      req.ip,
    );
    sendDownload(
      res,
      buffer,
      filename,
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    );
  };

  duplicate = async (req: Request, res: Response): Promise<void> => {
    const data = await quotationService.duplicate(
      (req.parsedParams as IdParamDtoType).id,
      (req as AuthRequest).user,
      actorType(req),
      req.ip,
    );
    HttpResponse.created(res, data, "Quotation duplicated");
  };

  submitForApproval = async (req: Request, res: Response): Promise<void> => {
    const body = req.body as ApprovalNotesDtoType;
    const data = await quotationService.submitForApproval(
      (req.parsedParams as IdParamDtoType).id,
      (req as AuthRequest).user,
      actorType(req),
      body.notes,
      req.ip,
    );
    HttpResponse.ok(res, data, "Quotation submitted for approval");
  };

  approve = async (req: Request, res: Response): Promise<void> => {
    const body = req.body as ApprovalNotesDtoType;
    const data = await quotationService.approve(
      (req.parsedParams as IdParamDtoType).id,
      (req as AuthRequest).user,
      actorType(req),
      body.notes,
      req.ip,
    );
    HttpResponse.ok(res, data, "Quotation approved");
  };

  reject = async (req: Request, res: Response): Promise<void> => {
    const body = req.body as ApprovalNotesDtoType;
    const data = await quotationService.reject(
      (req.parsedParams as IdParamDtoType).id,
      (req as AuthRequest).user,
      actorType(req),
      body.notes,
      req.ip,
    );
    HttpResponse.ok(res, data, "Quotation rejected");
  };

  sendEmail = async (req: Request, res: Response): Promise<void> => {
    const body = req.body as SendEmailDtoType;
    const data = await quotationService.sendEmail(
      (req.parsedParams as IdParamDtoType).id,
      body.to,
      (req as AuthRequest).user,
      actorType(req),
      body.subject,
      body.message,
      req.ip,
    );
    HttpResponse.ok(res, data, "Quotation email sent");
  };

  getComments = async (req: Request, res: Response): Promise<void> => {
    const id = (req.parsedParams as IdParamDtoType).id;
    await quotationService.getById(id, (req as AuthRequest).user);
    const data = await quotationService.getComments(id);
    HttpResponse.ok(res, data, "Comments fetched");
  };

  addComment = async (req: Request, res: Response): Promise<void> => {
    const user = (req as AuthRequest).user;
    const id = (req.parsedParams as IdParamDtoType).id;
    await quotationService.getById(id, user);
    const data = await quotationService.addComment(
      id,
      req.body as CreateCommentDtoType,
      user,
      actorType(req),
      req.ip,
    );
    HttpResponse.created(res, data, "Comment added");
  };

  getAttachments = async (req: Request, res: Response): Promise<void> => {
    const id = (req.parsedParams as IdParamDtoType).id;
    await quotationService.getById(id, (req as AuthRequest).user);
    const data = await quotationService.getAttachments(id);
    HttpResponse.ok(res, data, "Attachments fetched");
  };

  addAttachment = async (req: Request, res: Response): Promise<void> => {
    const user = (req as AuthRequest).user;
    const id = (req.parsedParams as IdParamDtoType).id;
    await quotationService.getById(id, user);
    const file = req.file;
    const attachmentPath = (req as Request & { attachmentPath?: string })
      .attachmentPath;
    if (!file || !attachmentPath) {
      HttpResponse.badRequest(res, "No file uploaded");
      return;
    }
    const data = await quotationService.addAttachment(
      {
        quotationId: id,
        fileName: file.originalname,
        filePath: attachmentPath,
        mimeType: file.mimetype,
        fileSize: file.size,
        uploadedByUserId: user.role === "SUPER_ADMIN" ? user.id : null,
      },
      user,
      actorType(req),
      req.ip,
    );
    HttpResponse.created(res, data, "Attachment uploaded");
  };

  deleteAttachment = async (req: Request, res: Response): Promise<void> => {
    const params = req.parsedParams as AttachmentIdParamDtoType;
    const user = (req as AuthRequest).user;
    await quotationService.getById(params.id, user);
    await quotationService.deleteAttachment(
      params.id,
      params.attachmentId,
      user,
      actorType(req),
      req.ip,
    );
    HttpResponse.ok(res, null, "Attachment deleted");
  };

  getHistory = async (req: Request, res: Response): Promise<void> => {
    const id = (req.parsedParams as IdParamDtoType).id;
    await quotationService.getById(id, (req as AuthRequest).user);
    const data = await quotationService.getHistory(id);
    HttpResponse.ok(res, data, "Status history fetched");
  };

  getTimeline = async (req: Request, res: Response): Promise<void> => {
    const id = (req.parsedParams as IdParamDtoType).id;
    const data = await quotationService.getTimeline(id, (req as AuthRequest).user);
    res.setHeader("Cache-Control", "private, no-store");
    HttpResponse.ok(res, data, "Quotation timeline fetched");
  };

  getVersionSnapshot = async (req: Request, res: Response): Promise<void> => {
    const { id, versionId } = req.parsedParams as { id: string; versionId: string };
    const data = await quotationService.getVersionSnapshot(
      id,
      versionId,
      (req as AuthRequest).user,
    );
    res.setHeader("Cache-Control", "private, no-store");
    HttpResponse.ok(res, data, "Quotation version snapshot fetched");
  };

}

export default new QuotationController();
