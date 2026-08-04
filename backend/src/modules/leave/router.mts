// src/modules/leave/router.mts

import { Router } from "express";
import { AppModule } from "@prisma/client.ts";
import controller from "./controller.mts";
import authMiddleware, {
  requireRole,
  requireModulePermission,
} from "@/middlewares/authMiddleware.mts";
import { validate } from "@/lib/validator.mts";
import asyncHandler from "@/lib/asyncHandler.mts";
import {
  CreateLeaveRequestDto,
  IdParamDto,
  LeaveListQueryDto,
  ReviewLeaveDto,
} from "./dto.mts";

const router = Router();
router.use(authMiddleware);
router.use(requireRole("SUPER_ADMIN", "TECHNICIAN"));

router.get(
  "/",
  requireModulePermission(AppModule.LEAVE, "view"),
  validate(LeaveListQueryDto, "query"),
  asyncHandler(controller.list),
);

router.post(
  "/",
  requireModulePermission(AppModule.LEAVE, "create"),
  validate(CreateLeaveRequestDto),
  asyncHandler(controller.create),
);

router.get(
  "/:id",
  requireModulePermission(AppModule.LEAVE, "view"),
  validate(IdParamDto, "params"),
  asyncHandler(controller.getById),
);

router.post(
  "/:id/approve",
  requireRole("SUPER_ADMIN"),
  requireModulePermission(AppModule.LEAVE, "approve"),
  validate(IdParamDto, "params"),
  validate(ReviewLeaveDto),
  asyncHandler(controller.approve),
);

router.post(
  "/:id/reject",
  requireRole("SUPER_ADMIN"),
  requireModulePermission(AppModule.LEAVE, "approve"),
  validate(IdParamDto, "params"),
  validate(ReviewLeaveDto),
  asyncHandler(controller.reject),
);

router.post(
  "/:id/cancel",
  requireModulePermission(AppModule.LEAVE, "create"),
  validate(IdParamDto, "params"),
  asyncHandler(controller.cancel),
);

export default router;
