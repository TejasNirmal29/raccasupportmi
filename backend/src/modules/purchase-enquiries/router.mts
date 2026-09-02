// src/modules/purchase-enquiries/router.mts

import { Router } from "express";
import { AppModule } from "@prisma/client.ts";
import controller from "./controller.mts";
import authMiddleware, {
  requireRole,
  requireSystemAdmin,
  requireModulePermission,
} from "@/middlewares/authMiddleware.mts";
import { validate } from "@/lib/validator.mts";
import asyncHandler from "@/lib/asyncHandler.mts";
import {
  ConvertEnquiryDto,
  CreateFromQuotationDto,
  CreatePurchaseEnquiryDto,
  IdParamDto,
  PurchaseEnquiryListQueryDto,
  UpdatePurchaseEnquiryDto,
} from "./dto.mts";

const router = Router();
router.use(authMiddleware);
router.use(requireRole("SUPER_ADMIN", "TECHNICIAN"));

router.get(
  "/",
  requireModulePermission(AppModule.PURCHASE_ENQUIRY, "view"),
  validate(PurchaseEnquiryListQueryDto, "query"),
  asyncHandler(controller.list),
);

router.post(
  "/from-quotation",
  requireModulePermission(AppModule.PURCHASE_ENQUIRY, "create"),
  validate(CreateFromQuotationDto),
  asyncHandler(controller.createFromQuotation),
);

router.post(
  "/",
  requireModulePermission(AppModule.PURCHASE_ENQUIRY, "create"),
  validate(CreatePurchaseEnquiryDto),
  asyncHandler(controller.create),
);

router.post(
  "/:id/send",
  requireModulePermission(AppModule.PURCHASE_ENQUIRY, "edit"),
  validate(IdParamDto, "params"),
  asyncHandler(controller.send),
);

router.post(
  "/:id/close",
  requireModulePermission(AppModule.PURCHASE_ENQUIRY, "edit"),
  validate(IdParamDto, "params"),
  asyncHandler(controller.close),
);

router.post(
  "/:id/convert",
  requireModulePermission(AppModule.PURCHASE_ENQUIRY, "edit"),
  validate(IdParamDto, "params"),
  validate(ConvertEnquiryDto),
  asyncHandler(controller.convert),
);

router.get(
  "/:id",
  requireModulePermission(AppModule.PURCHASE_ENQUIRY, "view"),
  validate(IdParamDto, "params"),
  asyncHandler(controller.getById),
);

router.patch(
  "/:id",
  requireModulePermission(AppModule.PURCHASE_ENQUIRY, "edit"),
  validate(IdParamDto, "params"),
  validate(UpdatePurchaseEnquiryDto),
  asyncHandler(controller.update),
);

router.delete(
  "/:id",
  requireSystemAdmin,
  validate(IdParamDto, "params"),
  asyncHandler(controller.remove),
);

export default router;
