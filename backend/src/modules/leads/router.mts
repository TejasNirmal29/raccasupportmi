// src/modules/leads/router.mts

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
import { leadPublicRateLimiter } from "@/middlewares/rate-limit.middleware.mts";
import {
  AssignLeadDto,
  CampaignListQueryDto,
  CreateCampaignDto,
  CreateLeadDto,
  IdParamDto,
  LeadListQueryDto,
  PublicLeadParamsDto,
  PublicSubmitLeadDto,
  UpdateCampaignDto,
  UpdateLeadDto,
} from "./dto.mts";

const router = Router();

router.get(
  "/public/:campaign/:platform",
  leadPublicRateLimiter,
  validate(PublicLeadParamsDto, "params"),
  asyncHandler(controller.getPublic),
);

router.post(
  "/public/:campaign/:platform",
  leadPublicRateLimiter,
  validate(PublicLeadParamsDto, "params"),
  validate(PublicSubmitLeadDto),
  asyncHandler(controller.submitPublic),
);

router.use(authMiddleware);
router.use(requireRole("SUPER_ADMIN", "TECHNICIAN"));

router.get(
  "/platforms",
  requireModulePermission(AppModule.LEADS, "view"),
  asyncHandler(controller.listPlatforms),
);

router.get(
  "/campaigns",
  requireModulePermission(AppModule.LEADS, "view"),
  validate(CampaignListQueryDto, "query"),
  asyncHandler(controller.listCampaigns),
);

router.post(
  "/campaigns",
  requireRole("SUPER_ADMIN"),
  requireModulePermission(AppModule.LEADS, "create"),
  validate(CreateCampaignDto),
  asyncHandler(controller.createCampaign),
);

router.patch(
  "/campaigns/:id",
  requireRole("SUPER_ADMIN"),
  requireModulePermission(AppModule.LEADS, "edit"),
  validate(IdParamDto, "params"),
  validate(UpdateCampaignDto),
  asyncHandler(controller.updateCampaign),
);

router.get(
  "/",
  requireModulePermission(AppModule.LEADS, "view"),
  validate(LeadListQueryDto, "query"),
  asyncHandler(controller.list),
);

router.post(
  "/",
  requireModulePermission(AppModule.LEADS, "create"),
  validate(CreateLeadDto),
  asyncHandler(controller.create),
);

router.get(
  "/:id",
  requireModulePermission(AppModule.LEADS, "view"),
  validate(IdParamDto, "params"),
  asyncHandler(controller.getById),
);

router.patch(
  "/:id",
  requireModulePermission(AppModule.LEADS, "edit"),
  validate(IdParamDto, "params"),
  validate(UpdateLeadDto),
  asyncHandler(controller.update),
);

router.post(
  "/:id/assign",
  requireModulePermission(AppModule.LEADS, "edit"),
  validate(IdParamDto, "params"),
  validate(AssignLeadDto),
  asyncHandler(controller.assign),
);

router.delete(
  "/:id",
  requireSystemAdmin,
  validate(IdParamDto, "params"),
  asyncHandler(controller.softDelete),
);

export default router;
