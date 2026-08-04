import { Router } from "express";
import controller from "./controller.mts";
import authMiddleware, {
  requireRole,
  requireSystemAdmin,
} from "@/middlewares/authMiddleware.mts";
import { validate } from "@/lib/validator.mts";
import asyncHandler from "@/lib/asyncHandler.mts";
import {
  CreateAdminDto,
  UpdateAdminDto,
  AdminListQueryDto,
  IdParamDto,
} from "./dto.mts";

const router = Router();
router.use(authMiddleware);
router.use(requireRole("SUPER_ADMIN"));

router.get(
  "/",
  requireSystemAdmin,
  validate(AdminListQueryDto, "query"),
  asyncHandler(controller.getAll),
);

router.post(
  "/",
  requireSystemAdmin,
  validate(CreateAdminDto),
  asyncHandler(controller.create),
);

router.get(
  "/:id",
  validate(IdParamDto, "params"),
  asyncHandler(controller.getById),
);

router.patch(
  "/:id",
  validate(IdParamDto, "params"),
  validate(UpdateAdminDto),
  asyncHandler(controller.update),
);

router.patch(
  "/:id/toggle",
  requireSystemAdmin,
  validate(IdParamDto, "params"),
  asyncHandler(controller.toggle),
);

router.delete(
  "/:id",
  requireSystemAdmin,
  validate(IdParamDto, "params"),
  asyncHandler(controller.delete),
);

export default router;
