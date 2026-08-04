// src/modules/departments/router.mts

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
  CreateDepartmentDto,
  DepartmentListQueryDto,
  IdParamDto,
  UpdateDepartmentDto,
} from "./dto.mts";

const router = Router();
router.use(authMiddleware);
router.use(requireRole("SUPER_ADMIN"));

router.get(
  "/options",
  requireModulePermission(AppModule.DEPARTMENTS, "view"),
  asyncHandler(controller.getOptions),
);

router.get(
  "/",
  requireModulePermission(AppModule.DEPARTMENTS, "view"),
  validate(DepartmentListQueryDto, "query"),
  asyncHandler(controller.getAll),
);

router.post(
  "/",
  requireModulePermission(AppModule.DEPARTMENTS, "create"),
  validate(CreateDepartmentDto),
  asyncHandler(controller.create),
);

router.get(
  "/:id",
  requireModulePermission(AppModule.DEPARTMENTS, "view"),
  validate(IdParamDto, "params"),
  asyncHandler(controller.getById),
);

router.patch(
  "/:id",
  requireModulePermission(AppModule.DEPARTMENTS, "edit"),
  validate(IdParamDto, "params"),
  validate(UpdateDepartmentDto),
  asyncHandler(controller.update),
);

router.delete(
  "/:id",
  requireSystemAdmin,
  requireModulePermission(AppModule.DEPARTMENTS, "delete"),
  validate(IdParamDto, "params"),
  asyncHandler(controller.deactivate),
);

export default router;
