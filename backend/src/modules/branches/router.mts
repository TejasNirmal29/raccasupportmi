// src/modules/branches/router.mts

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
import { formRateLimiter } from "@/middlewares/rate-limit.middleware.mts";
import {
  BranchListQueryDto,
  CreateBranchDto,
  IdParamDto,
  TechnicianIdParamDto,
  UpdateBranchDto,
  UpdateTechnicianBranchesDto,
  UpdateUserBranchesDto,
  UserIdParamDto,
} from "./dto.mts";

const router = Router();

// Public customer ticket form: expose only active branch display options.
router.get(
  "/public-options",
  formRateLimiter,
  asyncHandler(controller.getPublicOptions),
);

router.use(authMiddleware);

// GET /branches/me — accessible to SUPER_ADMIN and TECHNICIAN
router.get(
  "/me",
  requireRole("SUPER_ADMIN", "TECHNICIAN"),
  asyncHandler(controller.getMe),
);

// Everything below is SUPER_ADMIN only
router.use(requireRole("SUPER_ADMIN"));

// GET /branches/options — must be registered before /:id
router.get(
  "/options",
  requireModulePermission(AppModule.BRANCHES, "view"),
  asyncHandler(controller.getOptions),
);

// ── User branch membership (system admin only — prevents self-expansion) ──
router.get(
  "/users/:userId",
  requireSystemAdmin,
  validate(UserIdParamDto, "params"),
  asyncHandler(controller.getUserMemberships),
);

router.put(
  "/users/:userId",
  requireSystemAdmin,
  validate(UserIdParamDto, "params"),
  validate(UpdateUserBranchesDto),
  asyncHandler(controller.updateUserMemberships),
);

// ── Technician branch membership (system admin only) ─────────────────────
router.get(
  "/technicians/:technicianId",
  requireSystemAdmin,
  validate(TechnicianIdParamDto, "params"),
  asyncHandler(controller.getTechnicianMemberships),
);

router.put(
  "/technicians/:technicianId",
  requireSystemAdmin,
  validate(TechnicianIdParamDto, "params"),
  validate(UpdateTechnicianBranchesDto),
  asyncHandler(controller.updateTechnicianMemberships),
);

// ── Branch directory (BRANCHES view) / mutations (system admin) ───────────
router.get(
  "/",
  requireModulePermission(AppModule.BRANCHES, "view"),
  validate(BranchListQueryDto, "query"),
  asyncHandler(controller.getAll),
);

router.post(
  "/",
  requireSystemAdmin,
  validate(CreateBranchDto),
  asyncHandler(controller.create),
);

router.post(
  "/:id/set-default",
  requireSystemAdmin,
  validate(IdParamDto, "params"),
  asyncHandler(controller.setDefault),
);

router.get(
  "/:id",
  requireModulePermission(AppModule.BRANCHES, "view"),
  validate(IdParamDto, "params"),
  asyncHandler(controller.getById),
);

router.patch(
  "/:id",
  requireSystemAdmin,
  validate(IdParamDto, "params"),
  validate(UpdateBranchDto),
  asyncHandler(controller.update),
);

router.delete(
  "/:id",
  requireSystemAdmin,
  validate(IdParamDto, "params"),
  asyncHandler(controller.deactivate),
);

export default router;
