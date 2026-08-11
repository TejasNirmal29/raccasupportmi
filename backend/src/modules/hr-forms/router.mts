import { Router } from "express";
import { AppModule } from "@prisma/client.ts";
import controller from "./controller.mts";
import authMiddleware, {
  requireRole,
  requireModulePermission,
} from "@/middlewares/authMiddleware.mts";
import { validate } from "@/lib/validator.mts";
import asyncHandler from "@/lib/asyncHandler.mts";
import { formRateLimiter } from "@/middlewares/rate-limit.middleware.mts";
import {
  hrFormDocumentUploadMiddleware,
  uploadRateLimiter,
} from "@/middlewares/upload.mts";
import {
  ApproveOnboardingDto,
  AttachmentParamDto,
  HrFormKindSlugDto,
  HrFormSubmissionListQueryDto,
  IdParamDto,
  PublicHrFormQueryDto,
  RetirementDownloadQueryDto,
  RetirementStatusQueryDto,
  ReviewHrFormDto,
  SubmitOnboardingDto,
  SubmitRetirementDto,
  UpdateHrFormLinkDto,
  UploadReturnDocsDto,
} from "./dto.mts";

const router = Router();

router.get(
  "/public/:kind",
  formRateLimiter,
  validate(HrFormKindSlugDto, "params"),
  validate(PublicHrFormQueryDto, "query"),
  asyncHandler(controller.getPublic),
);

router.post(
  "/public/onboarding/submit",
  formRateLimiter,
  validate(SubmitOnboardingDto),
  asyncHandler(controller.submitOnboarding),
);

router.post(
  "/public/retirement/submit",
  formRateLimiter,
  validate(SubmitRetirementDto),
  asyncHandler(controller.submitRetirement),
);

router.get(
  "/public/retirement/status",
  formRateLimiter,
  validate(RetirementStatusQueryDto, "query"),
  asyncHandler(controller.getRetirementStatus),
);

router.get(
  "/public/retirement/download",
  formRateLimiter,
  validate(RetirementDownloadQueryDto, "query"),
  asyncHandler(controller.downloadReturnDocPublic),
);

router.use(authMiddleware);
router.use(requireRole("SUPER_ADMIN"));

router.get(
  "/links",
  requireModulePermission(AppModule.TECHNICIANS, "view"),
  asyncHandler(controller.getLinks),
);

router.post(
  "/links/:kind/regenerate",
  requireModulePermission(AppModule.TECHNICIANS, "edit"),
  validate(HrFormKindSlugDto, "params"),
  asyncHandler(controller.regenerateLink),
);

router.patch(
  "/links/:kind",
  requireModulePermission(AppModule.TECHNICIANS, "edit"),
  validate(HrFormKindSlugDto, "params"),
  validate(UpdateHrFormLinkDto),
  asyncHandler(controller.updateLink),
);

router.get(
  "/submissions",
  requireModulePermission(AppModule.TECHNICIANS, "view"),
  validate(HrFormSubmissionListQueryDto, "query"),
  asyncHandler(controller.listSubmissions),
);

router.post(
  "/submissions/:id/approve-onboarding",
  requireModulePermission(AppModule.TECHNICIANS, "create"),
  validate(IdParamDto, "params"),
  validate(ApproveOnboardingDto),
  asyncHandler(controller.approveOnboarding),
);

router.post(
  "/submissions/:id/approve-retirement",
  requireModulePermission(AppModule.TECHNICIANS, "edit"),
  validate(IdParamDto, "params"),
  validate(ReviewHrFormDto),
  asyncHandler(controller.approveRetirement),
);

router.post(
  "/submissions/:id/reject",
  requireModulePermission(AppModule.TECHNICIANS, "edit"),
  validate(IdParamDto, "params"),
  validate(ReviewHrFormDto),
  asyncHandler(controller.reject),
);

router.post(
  "/submissions/:id/return-documents",
  requireModulePermission(AppModule.TECHNICIANS, "edit"),
  uploadRateLimiter,
  validate(IdParamDto, "params"),
  hrFormDocumentUploadMiddleware(),
  validate(UploadReturnDocsDto),
  asyncHandler(controller.uploadReturnDocuments),
);

router.post(
  "/submissions/:id/resend-return-docs-email",
  requireModulePermission(AppModule.TECHNICIANS, "edit"),
  validate(IdParamDto, "params"),
  asyncHandler(controller.resendReturnDocsEmail),
);

router.get(
  "/submissions/:id/attachments/:attachmentId/download",
  requireModulePermission(AppModule.TECHNICIANS, "view"),
  validate(AttachmentParamDto, "params"),
  asyncHandler(controller.downloadReturnDocAdmin),
);

export default router;
