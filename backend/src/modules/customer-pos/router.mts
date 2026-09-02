// src/modules/customer-pos/router.mts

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
  CreateCustomerPoDto,
  CustomerPoListQueryDto,
  IdParamDto,
  UpdateCustomerPoDto,
} from "./dto.mts";
import { customerPoUploadMiddleware } from "./upload.mts";

const router = Router();
router.use(authMiddleware);
router.use(requireRole("SUPER_ADMIN", "TECHNICIAN"));

router.get(
  "/",
  requireModulePermission(AppModule.CUSTOMER_POS, "view"),
  validate(CustomerPoListQueryDto, "query"),
  asyncHandler(controller.list),
);

router.post(
  "/",
  requireModulePermission(AppModule.CUSTOMER_POS, "create"),
  customerPoUploadMiddleware(),
  validate(CreateCustomerPoDto),
  asyncHandler(controller.create),
);

router.get(
  "/:id/file",
  requireModulePermission(AppModule.CUSTOMER_POS, "view"),
  validate(IdParamDto, "params"),
  asyncHandler(controller.getFile),
);

router.get(
  "/:id",
  requireModulePermission(AppModule.CUSTOMER_POS, "view"),
  validate(IdParamDto, "params"),
  asyncHandler(controller.getById),
);

router.patch(
  "/:id",
  requireModulePermission(AppModule.CUSTOMER_POS, "edit"),
  validate(IdParamDto, "params"),
  validate(UpdateCustomerPoDto),
  asyncHandler(controller.update),
);

router.delete(
  "/:id",
  requireSystemAdmin,
  validate(IdParamDto, "params"),
  asyncHandler(controller.remove),
);

export default router;
