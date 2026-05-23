import { Router } from "express";
import controller from "./controller.mts";
import authMiddleware, { requireRole } from "@/middlewares/authMiddleware.mts";
import { validate } from "@/lib/validator.mts";
import asyncHandler from "@/lib/asyncHandler.mts";
import {
  CreateTechnicianDto,
  UpdateTechnicianDto,
  UpdateTechnicianProfileDto,
  TechnicianListQueryDto,
  IdParamDto,
  BulkCreateTechnicianDto,
  BulkSendCredentialsDto,
} from "./dto.mts";

const router = Router();
router.use(authMiddleware);

// TECHNICIAN only — update own profile
router.patch(
  "/profile",
  requireRole("TECHNICIAN"),
  validate(UpdateTechnicianProfileDto),
  asyncHandler(controller.updateProfile),
);

// TECHNICIAN only — get own profile
router.get(
  "/profile",
  requireRole("TECHNICIAN"),
  asyncHandler(controller.getProfile),
);

// Technician options for dropdown/select
router.get(
  "/options",
  requireRole("SUPER_ADMIN", "TECHNICIAN"),
  asyncHandler(controller.getOptions),
);

// ── Export routes ────────────────────────────────────────────────
router.get(
  "/export/excel",
  requireRole("SUPER_ADMIN", "TECHNICIAN"),
  validate(TechnicianListQueryDto, "query"),
  asyncHandler(controller.exportTechniciansExcel),
);

router.get(
  "/export/csv",
  requireRole("SUPER_ADMIN", "TECHNICIAN"),
  validate(TechnicianListQueryDto, "query"),
  asyncHandler(controller.exportTechniciansCsv),
);

router.get(
  "/export/pdf",
  requireRole("SUPER_ADMIN", "TECHNICIAN"),
  validate(TechnicianListQueryDto, "query"),
  asyncHandler(controller.exportTechniciansPdf),
);

// SUPER_ADMIN + TECHNICIAN (read)
router.get(
  "/",
  requireRole("SUPER_ADMIN", "TECHNICIAN"),
  validate(TechnicianListQueryDto, "query"),
  asyncHandler(controller.getAll),
);

router.get(
  "/:id",
  requireRole("SUPER_ADMIN", "TECHNICIAN"),
  validate(IdParamDto, "params"),
  asyncHandler(controller.getById),
);

// SUPER_ADMIN only (write)
router.post(
  "/",
  requireRole("SUPER_ADMIN"),
  validate(CreateTechnicianDto),
  asyncHandler(controller.create),
);

router.patch(
  "/:id",
  requireRole("SUPER_ADMIN"),
  validate(IdParamDto, "params"),
  validate(UpdateTechnicianDto),
  asyncHandler(controller.update),
);

router.delete(
  "/:id",
  requireRole("SUPER_ADMIN"),
  validate(IdParamDto, "params"),
  asyncHandler(controller.delete),
);
router.post(
  "/bulk",
  requireRole("SUPER_ADMIN"),
  validate(BulkCreateTechnicianDto),
  asyncHandler(controller.bulkCreate),
);
router.post(
  "/bulk-send-credentials",
  requireRole("SUPER_ADMIN"),
  validate(BulkSendCredentialsDto),
  asyncHandler(controller.bulkSendCredentials),
);

export default router;
