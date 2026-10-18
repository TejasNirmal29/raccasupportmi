import { Router } from "express";
import rateLimit from "express-rate-limit";
import multer from "multer";
import authMiddleware, { requireModulePermission } from "@/middlewares/authMiddleware.mts";
import { AppModule } from "@prisma/client.ts";
import asyncHandler from "@/lib/asyncHandler.mts";
import { validate } from "@/lib/validator.mts";
import { iravyaProcurementController as controller } from "./controller.mts";
import { OfferUploadDto, OfferUploadQueryDto, ProcurementMessageDto, ReceiveRequestDto, ReceiveSelectionDto, SaveOffersDto, SubscriptionSyncDto, UpdateStatusDto } from "./validation.mts";
import { z } from "zod";
import { AppError } from "@/middlewares/error.middleware.mts";
import { isAllowedOfferAttachmentMetadata, MAX_IRAVYA_ATTACHMENT_BYTES } from "./attachment-security.mts";

const router = Router();
const IdParamDto = z.object({ id: z.string().cuid() });
const offerUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_IRAVYA_ATTACHMENT_BYTES, files: 1 },
  fileFilter: (_req, file, callback) => {
    const allowed = isAllowedOfferAttachmentMetadata(file.originalname, file.mimetype);
    if (!allowed) return callback(new AppError("Only PDF, JPG, PNG, WEBP, DOCX, or XLSX files are allowed", 400));
    callback(null, true);
  },
}).single("file");
const procurementWebhookLimit = rateLimit({ windowMs: 60_000, max: 60, standardHeaders: true, legacyHeaders: false });

// Signed server-to-server callbacks. Do not put these behind browser session auth.

router.post("/webhook", procurementWebhookLimit, validate(ReceiveRequestDto), asyncHandler(controller.receive));
router.post("/webhook/subscription-sync", procurementWebhookLimit, validate(SubscriptionSyncDto), asyncHandler(controller.syncSubscription));
router.post("/webhook/:riplRequestId/selection", procurementWebhookLimit, validate(ReceiveSelectionDto), asyncHandler(controller.selection));

router.use(authMiddleware);
router.use(requireModulePermission(AppModule.IRAVYA_PROCUREMENT, "view"));

router.get("/", asyncHandler(controller.list));
router.get("/:id/attachments/:index", validate(z.object({ id: z.string().cuid(), index: z.coerce.number().int().min(0).max(9) }), "params"), asyncHandler(controller.downloadAttachment));
router.post("/:id/offer-attachments", requireModulePermission(AppModule.IRAVYA_PROCUREMENT, "edit"), validate(OfferUploadDto, "params"), validate(OfferUploadQueryDto, "query"), offerUpload, asyncHandler(controller.uploadOfferAttachment));
router.get("/:id/messages", validate(IdParamDto, "params"), asyncHandler(controller.messages));
router.post("/:id/messages", requireModulePermission(AppModule.IRAVYA_PROCUREMENT, "edit"), validate(IdParamDto, "params"), validate(ProcurementMessageDto), asyncHandler(controller.sendMessage));
router.get("/:id", validate(IdParamDto, "params"), asyncHandler(controller.get));
router.put("/:id/offers", requireModulePermission(AppModule.IRAVYA_PROCUREMENT, "edit"), validate(IdParamDto, "params"), validate(SaveOffersDto), asyncHandler(controller.saveOffers));
router.patch("/:id/status", requireModulePermission(AppModule.IRAVYA_PROCUREMENT, "edit"), validate(IdParamDto, "params"), validate(UpdateStatusDto), asyncHandler(controller.updateStatus));

export default router;
