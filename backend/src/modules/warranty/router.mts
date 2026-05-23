import { Router } from "express";
import { z } from "zod";
import controller from "./controller.mts";
import authMiddleware, {
  requireRole,
  requireSystemAdmin,
} from "@/middlewares/authMiddleware.mts";
import { validate } from "@/lib/validator.mts";
import asyncHandler from "@/lib/asyncHandler.mts";
import {
  warrantyInvoiceUploadMiddleware,
  uploadRateLimiter,
} from "@/middlewares/upload.mts";
import {
  CreateWarrantyDto,
  UpdateWarrantyDto,
  WarrantyListQueryDto,
  WarrantyLookupQueryDto,
  IdParamDto,
} from "./dto.mts";

const router = Router();
router.use(authMiddleware);

// GET /warranties/lookup?serialNumber=X&customerId=Y  — must be before /:id
router.get(
  "/lookup",
  requireRole("SUPER_ADMIN", "TECHNICIAN"), // technicians need lookup for ticket creation
  validate(WarrantyLookupQueryDto, "query"),
  asyncHandler(controller.lookup),
);

// ── Export routes ────────────────────────────────────────────────
router.get(
  "/export/excel",
  requireRole("SUPER_ADMIN"),
  validate(WarrantyListQueryDto, "query"),
  asyncHandler(controller.exportWarrantiesExcel),
);

router.get(
  "/export/csv",
  requireRole("SUPER_ADMIN"),
  validate(WarrantyListQueryDto, "query"),
  asyncHandler(controller.exportWarrantiesCsv),
);

router.get(
  "/export/pdf",
  requireRole("SUPER_ADMIN"),
  validate(WarrantyListQueryDto, "query"),
  asyncHandler(controller.exportWarrantiesPdf),
);

router.get(
  "/",
  requireRole("SUPER_ADMIN"), // list is admin-only
  validate(WarrantyListQueryDto, "query"),
  asyncHandler(controller.getAll),
);

router.get(
  "/:id",
  requireRole("SUPER_ADMIN"), // detail is admin-only
  validate(IdParamDto, "params"),
  asyncHandler(controller.getById),
);

router.post(
  "/",
  requireRole("SUPER_ADMIN"),
  uploadRateLimiter,
  warrantyInvoiceUploadMiddleware(),
  validate(CreateWarrantyDto),
  asyncHandler(controller.create),
);

router.patch(
  "/:id",
  requireRole("SUPER_ADMIN"),
  uploadRateLimiter,
  warrantyInvoiceUploadMiddleware(),
  validate(IdParamDto, "params"),
  validate(UpdateWarrantyDto),
  asyncHandler(controller.update),
);

router.delete(
  "/:id",
  requireSystemAdmin,
  validate(IdParamDto, "params"),
  asyncHandler(controller.delete),
);

export default router;
