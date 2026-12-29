import { Router } from "express";
import { AppModule } from "@prisma/client.ts";
import controller from "./controller.mts";
import quotationService from "./service.mts";
import { z } from "zod";
import { ActorType } from "@prisma/client.ts";
import authMiddleware, {
  requireRole,
  requireSystemAdmin,
  requireQuotationPermission,
  requireAnyModulePermission,
} from "@/middlewares/authMiddleware.mts";
import { validate } from "@/lib/validator.mts";
import asyncHandler from "@/lib/asyncHandler.mts";
import {
  CreateQuotationDto,
  UpdateQuotationDto,
  UpdateBuybackCollectionDto,
  QuotationListQueryDto,
  QuotationStatsQueryDto,
  IdParamDto,
  ProductSourcingNotesParamsDto,
  ProductSourcingNotesQueryDto,
  QuotationExcelExportQueryDto,
  QuotationPdfExportQueryDto,
  AttachmentIdParamDto,
  VersionSnapshotParamDto,
  BrandingSlotParamDto,
  BulkStatusDto,
  BulkDeleteDto,
  CreateCommentDto,
  ApprovalNotesDto,
  CloseQuotationDto,
  RescheduleFollowUpDto,
  // SendEmailDto — re-enable with POST /:id/send-email when UI ships
} from "./dto.mts";
import { UpdateQuotationSettingsDto } from "./settings.dto.mts";
import { brandingUploadMiddleware, quotationAttachmentUploadMiddleware } from "./branding-upload.mts";

const router = Router();
router.use(authMiddleware);
router.use(requireRole("SUPER_ADMIN", "TECHNICIAN"));

router.get(
  "/",
  requireQuotationPermission("view"),
  validate(QuotationListQueryDto, "query"),
  asyncHandler(controller.getAll),
);

router.get(
  "/stats",
  requireQuotationPermission("view"),
  validate(QuotationStatsQueryDto, "query"),
  asyncHandler(controller.getStats),
);

router.get(
  "/products/:productId/sourcing-notes",
  requireQuotationPermission("edit"),
  validate(ProductSourcingNotesParamsDto, "params"),
  validate(ProductSourcingNotesQueryDto, "query"),
  asyncHandler(controller.getProductSourcingNotes),
);

// Settings read — admins and technicians with quotation access (form defaults / export).
// Mutations / branding — admins only.
router.get(
  "/settings",
  // Delivery challan forms read company header settings for their PDF preview.
  // That read must not grant quotation access to a DC-only technician.
  requireAnyModulePermission([
    [AppModule.QUOTATIONS, "view"],
    [AppModule.DELIVERY_CHALLANS, "view"],
  ]),
  asyncHandler(controller.getSettings),
);

router.patch(
  "/settings",
  requireRole("SUPER_ADMIN"),
  requireQuotationPermission("edit"),
  validate(UpdateQuotationSettingsDto),
  asyncHandler(controller.updateSettings),
);

router.post(
  "/settings/branding/:slot",
  requireRole("SUPER_ADMIN"),
  requireQuotationPermission("edit"),
  validate(BrandingSlotParamDto, "params"),
  brandingUploadMiddleware(),
  asyncHandler(controller.uploadBranding),
);

router.delete(
  "/settings/branding/:slot",
  requireRole("SUPER_ADMIN"),
  requireQuotationPermission("edit"),
  validate(BrandingSlotParamDto, "params"),
  asyncHandler(controller.removeBranding),
);

router.get(
  "/preview/pdf",
  requireQuotationPermission("export"),
  validate(QuotationPdfExportQueryDto, "query"),
  asyncHandler(controller.previewPdf),
);

router.post(
  "/bulk/status",
  requireQuotationPermission("edit"),
  validate(BulkStatusDto),
  asyncHandler(controller.bulkStatus),
);

router.post(
  "/bulk/delete",
  requireSystemAdmin,
  validate(BulkDeleteDto),
  asyncHandler(controller.bulkDelete),
);

router.post(
  "/",
  requireQuotationPermission("create"),
  validate(CreateQuotationDto),
  asyncHandler(controller.create),
);

router.post(
  "/:id/follow-up/reschedule",
  requireQuotationPermission("edit"),
  validate(IdParamDto, "params"),
  validate(RescheduleFollowUpDto),
  asyncHandler(controller.rescheduleFollowUp),
);

router.post(
  "/:id/follow-up/close",
  requireQuotationPermission("edit"),
  validate(IdParamDto, "params"),
  validate(CloseQuotationDto),
  asyncHandler(controller.closeFromFollowUp),
);

router.get(
  "/:id/export/pdf",
  requireQuotationPermission("export"),
  validate(IdParamDto, "params"),
  validate(QuotationPdfExportQueryDto, "query"),
  asyncHandler(controller.exportPdf),
);

router.get(
  "/:id/export/excel",
  requireQuotationPermission("export"),
  validate(IdParamDto, "params"),
  validate(QuotationExcelExportQueryDto, "query"),
  asyncHandler(controller.exportExcel),
);

router.get(
  "/:id/export/excel/products",
  requireQuotationPermission("export"),
  validate(IdParamDto, "params"),
  asyncHandler(controller.exportProductsExcel),
);

router.post(
  "/:id/duplicate",
  requireQuotationPermission("create"),
  validate(IdParamDto, "params"),
  asyncHandler(controller.duplicate),
);

router.post(
  "/:id/revise",
  requireQuotationPermission("create"),
  validate(IdParamDto, "params"),
  asyncHandler(async (req, res) => {
    const actor = req.user!;
    const actorType = actor.role === "TECHNICIAN" ? ActorType.TECHNICIAN : ActorType.USER;
    const data = await quotationService.reviseQuotation(String(req.params.id), actor, actorType, req.ip);
    res.status(201).json({ success: true, data });
  }),
);

router.patch(
  "/:id/buybacks/:buybackId/collection",
  requireQuotationPermission("edit"),
  validate(z.object({ id: z.string().cuid(), buybackId: z.string().cuid() }), "params"),
  validate(UpdateBuybackCollectionDto),
  asyncHandler(async (req, res) => {
    const actor = req.user!;
    const actorType = actor.role === "TECHNICIAN" ? ActorType.TECHNICIAN : ActorType.USER;
    const data = await quotationService.updateBuybackCollection(
      String(req.params.id),
      String(req.params.buybackId),
      req.body.collectionStatus,
      actor,
      actorType,
      req.ip,
    );
    res.json({ success: true, data });
  }),
);

router.post(
  "/:id/submit-for-approval",
  requireQuotationPermission("edit"),
  validate(IdParamDto, "params"),
  validate(ApprovalNotesDto),
  asyncHandler(controller.submitForApproval),
);

router.post(
  "/:id/approve",
  requireQuotationPermission("approve"),
  validate(IdParamDto, "params"),
  validate(ApprovalNotesDto),
  asyncHandler(controller.approve),
);

router.post(
  "/:id/reject",
  requireQuotationPermission("approve"),
  validate(IdParamDto, "params"),
  validate(ApprovalNotesDto),
  asyncHandler(controller.reject),
);

// Email send intentionally deferred. Keep route disabled until UI ships Send Email.
// router.post(
//   "/:id/send-email",
//   requireQuotationPermission("export"),
//   validate(IdParamDto, "params"),
//   validate(SendEmailDto),
//   asyncHandler(controller.sendEmail),
// );

router.get(
  "/:id/comments",
  requireQuotationPermission("view"),
  validate(IdParamDto, "params"),
  asyncHandler(controller.getComments),
);

router.post(
  "/:id/comments",
  requireQuotationPermission("edit"),
  validate(IdParamDto, "params"),
  validate(CreateCommentDto),
  asyncHandler(controller.addComment),
);

router.get(
  "/:id/attachments",
  requireQuotationPermission("view"),
  validate(IdParamDto, "params"),
  asyncHandler(controller.getAttachments),
);

router.post(
  "/:id/attachments",
  requireQuotationPermission("edit"),
  validate(IdParamDto, "params"),
  quotationAttachmentUploadMiddleware(),
  asyncHandler(controller.addAttachment),
);

router.delete(
  "/:id/attachments/:attachmentId",
  requireQuotationPermission("edit"),
  validate(AttachmentIdParamDto, "params"),
  asyncHandler(controller.deleteAttachment),
);

router.get(
  "/:id/history",
  requireQuotationPermission("view"),
  validate(IdParamDto, "params"),
  asyncHandler(controller.getHistory),
);

router.get(
  "/:id/timeline",
  requireQuotationPermission("view"),
  validate(IdParamDto, "params"),
  asyncHandler(controller.getTimeline),
);

router.get(
  "/:id/versions/:versionId",
  requireQuotationPermission("view"),
  validate(VersionSnapshotParamDto, "params"),
  asyncHandler(controller.getVersionSnapshot),
);

router.get(
  "/:id",
  requireQuotationPermission("view"),
  validate(IdParamDto, "params"),
  asyncHandler(controller.getById),
);

router.patch(
  "/:id",
  requireQuotationPermission("edit"),
  validate(IdParamDto, "params"),
  validate(UpdateQuotationDto),
  asyncHandler(controller.update),
);

router.delete(
  "/:id",
  requireSystemAdmin,
  validate(IdParamDto, "params"),
  asyncHandler(controller.delete),
);

export default router;
