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

// Lookup used during ticket creation — TICKETS create OR WARRANTY view.
router.get(
  "/lookup",
  requireRole("SUPER_ADMIN", "TECHNICIAN"),
  requireModulePermission(AppModule.TICKETS, "create"),
  validate(WarrantyLookupQueryDto, "query"),
  asyncHandler(controller.lookup),
);

router.get(
  "/export/excel",
  requireRole("SUPER_ADMIN", "TECHNICIAN"),
  requireModulePermission(AppModule.WARRANTY, "view"),
  validate(WarrantyListQueryDto, "query"),
  asyncHandler(controller.exportWarrantiesExcel),
);

router.get(
  "/export/csv",
  requireRole("SUPER_ADMIN", "TECHNICIAN"),
  requireModulePermission(AppModule.WARRANTY, "view"),
  validate(WarrantyListQueryDto, "query"),
  asyncHandler(controller.exportWarrantiesCsv),
);

router.get(
  "/export/pdf",
  requireRole("SUPER_ADMIN", "TECHNICIAN"),
  requireModulePermission(AppModule.WARRANTY, "view"),
  validate(WarrantyListQueryDto, "query"),
  asyncHandler(controller.exportWarrantiesPdf),
);

router.get(
  "/",
  requireRole("SUPER_ADMIN", "TECHNICIAN"),
  requireModulePermission(AppModule.WARRANTY, "view"),
  validate(WarrantyListQueryDto, "query"),
  asyncHandler(controller.getAll),
);

router.get(
  "/:id",
  requireRole("SUPER_ADMIN", "TECHNICIAN"),
  requireModulePermission(AppModule.WARRANTY, "view"),
  validate(IdParamDto, "params"),
  asyncHandler(controller.getById),
);

router.post(
  "/",
  requireRole("SUPER_ADMIN", "TECHNICIAN"),
  requireModulePermission(AppModule.WARRANTY, "create"),
  uploadRateLimiter,
  warrantyInvoiceUploadMiddleware(),
  validate(CreateWarrantyDto),
  asyncHandler(controller.create),
);

router.patch(
  "/:id",
  requireRole("SUPER_ADMIN", "TECHNICIAN"),
  requireModulePermission(AppModule.WARRANTY, "edit"),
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
