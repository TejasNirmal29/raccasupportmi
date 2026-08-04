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
  receiptUploadMiddleware,
  uploadRateLimiter,
} from "@/middlewares/upload.mts";
import {
  CreateExpenseDto,
  UpdateExpenseDto,
  ApproveExpenseDto,
  ExpenseListQueryDto,
  MyExpenseListQueryDto,
  IdParamDto,
} from "./dto.mts";

const router = Router();
router.use(authMiddleware);

router.get(
  "/approval-admin-options",
  requireRole("SUPER_ADMIN", "TECHNICIAN"),
  requireModulePermission(AppModule.EXPENSES, "view"),
  asyncHandler(controller.getApprovalAdminOptions),
);

router.get(
  "/export/excel",
  requireRole("SUPER_ADMIN"),
  requireModulePermission(AppModule.EXPENSES, "view"),
  validate(ExpenseListQueryDto, "query"),
  asyncHandler(controller.exportExpensesExcel),
);

router.get(
  "/export/csv",
  requireRole("SUPER_ADMIN"),
  requireModulePermission(AppModule.EXPENSES, "view"),
  validate(ExpenseListQueryDto, "query"),
  asyncHandler(controller.exportExpensesCsv),
);

router.get(
  "/export/pdf",
  requireRole("SUPER_ADMIN"),
  requireModulePermission(AppModule.EXPENSES, "view"),
  validate(ExpenseListQueryDto, "query"),
  asyncHandler(controller.exportExpensesPdf),
);

router.get(
  "/my",
  requireRole("SUPER_ADMIN", "TECHNICIAN"),
  requireModulePermission(AppModule.EXPENSES, "view"),
  validate(MyExpenseListQueryDto, "query"),
  asyncHandler(controller.getMyExpenses),
);

router.get(
  "/",
  requireRole("SUPER_ADMIN"),
  requireModulePermission(AppModule.EXPENSES, "view"),
  validate(ExpenseListQueryDto, "query"),
  asyncHandler(controller.getAllExpenses),
);

router.get(
  "/:id",
  requireRole("SUPER_ADMIN", "TECHNICIAN"),
  requireModulePermission(AppModule.EXPENSES, "view"),
  validate(IdParamDto, "params"),
  asyncHandler(controller.getById),
);

router.post(
  "/",
  requireRole("SUPER_ADMIN", "TECHNICIAN"),
  requireModulePermission(AppModule.EXPENSES, "create"),
  uploadRateLimiter,
  receiptUploadMiddleware(),
  validate(CreateExpenseDto),
  asyncHandler(controller.create),
);

router.patch(
  "/:id",
  requireRole("SUPER_ADMIN", "TECHNICIAN"),
  requireModulePermission(AppModule.EXPENSES, "edit"),
  uploadRateLimiter,
  receiptUploadMiddleware(),
  validate(IdParamDto, "params"),
  validate(UpdateExpenseDto),
  asyncHandler(controller.update),
);

router.patch(
  "/:id/approve",
  requireRole("SUPER_ADMIN"),
  requireModulePermission(AppModule.EXPENSES, "approve"),
  validate(IdParamDto, "params"),
  validate(ApproveExpenseDto),
  asyncHandler(controller.approve),
);

router.delete(
  "/:id",
  requireRole("SUPER_ADMIN"),
  requireSystemAdmin,
  validate(IdParamDto, "params"),
  asyncHandler(controller.delete),
);

export default router;
