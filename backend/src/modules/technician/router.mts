import { Router } from "express";
import { AppModule } from "@prisma/client.ts";
import type { Request, Response, NextFunction } from "express";
import controller from "./controller.mts";
import authMiddleware, {
  requireRole,
  requireSystemAdmin,
  requireModulePermission,
  type AuthRequest,
} from "@/middlewares/authMiddleware.mts";
import { validate } from "@/lib/validator.mts";
import asyncHandler from "@/lib/asyncHandler.mts";
import {
  CreateTechnicianDto,
  UpdateTechnicianDto,
  UpdateTechnicianProfileDto,
  TechnicianListQueryDto,
  TechnicianOptionsQueryDto,
  IdParamDto,
  BulkCreateTechnicianDto,
  BulkSendCredentialsDto,
} from "./dto.mts";

/** Module gate for admin portal only — technicians keep options/read for field ops. */
const requireTechDirectoryView = (
  req: Request,
  res: Response,
  next: NextFunction,
): void => {
  if ((req as AuthRequest).user?.role === "TECHNICIAN") {
    next();
    return;
  }
  void requireModulePermission(AppModule.TECHNICIANS, "view")(req, res, next);
};

const router = Router();
router.use(authMiddleware);

router.patch(
  "/profile",
  requireRole("TECHNICIAN"),
  validate(UpdateTechnicianProfileDto),
  asyncHandler(controller.updateProfile),
);

router.get(
  "/profile",
  requireRole("TECHNICIAN"),
  asyncHandler(controller.getProfile),
);

router.get(
  "/options",
  requireRole("SUPER_ADMIN", "TECHNICIAN"),
  validate(TechnicianOptionsQueryDto, "query"),
  asyncHandler(controller.getOptions),
);

router.get(
  "/export/excel",
  requireRole("SUPER_ADMIN"),
  requireModulePermission(AppModule.TECHNICIANS, "view"),
  validate(TechnicianListQueryDto, "query"),
  asyncHandler(controller.exportTechniciansExcel),
);

router.get(
  "/export/csv",
  requireRole("SUPER_ADMIN"),
  requireModulePermission(AppModule.TECHNICIANS, "view"),
  validate(TechnicianListQueryDto, "query"),
  asyncHandler(controller.exportTechniciansCsv),
);

router.get(
  "/export/pdf",
  requireRole("SUPER_ADMIN"),
  requireModulePermission(AppModule.TECHNICIANS, "view"),
  validate(TechnicianListQueryDto, "query"),
  asyncHandler(controller.exportTechniciansPdf),
);

router.get(
  "/",
  requireRole("SUPER_ADMIN", "TECHNICIAN"),
  requireTechDirectoryView,
  validate(TechnicianListQueryDto, "query"),
  asyncHandler(controller.getAll),
);

router.get(
  "/:id",
  requireRole("SUPER_ADMIN", "TECHNICIAN"),
  requireTechDirectoryView,
  validate(IdParamDto, "params"),
  asyncHandler(controller.getById),
);

router.post(
  "/",
  requireRole("SUPER_ADMIN"),
  requireModulePermission(AppModule.TECHNICIANS, "create"),
  validate(CreateTechnicianDto),
  asyncHandler(controller.create),
);

router.patch(
  "/:id",
  requireRole("SUPER_ADMIN"),
  requireModulePermission(AppModule.TECHNICIANS, "edit"),
  validate(IdParamDto, "params"),
  validate(UpdateTechnicianDto),
  asyncHandler(controller.update),
);

router.delete(
  "/:id",
  requireRole("SUPER_ADMIN"),
  requireSystemAdmin,
  validate(IdParamDto, "params"),
  asyncHandler(controller.delete),
);

router.post(
  "/bulk",
  requireRole("SUPER_ADMIN"),
  requireModulePermission(AppModule.TECHNICIANS, "create"),
  validate(BulkCreateTechnicianDto),
  asyncHandler(controller.bulkCreate),
);

router.post(
  "/bulk-send-credentials",
  requireRole("SUPER_ADMIN"),
  requireModulePermission(AppModule.TECHNICIANS, "edit"),
  validate(BulkSendCredentialsDto),
  asyncHandler(controller.bulkSendCredentials),
);

export default router;
