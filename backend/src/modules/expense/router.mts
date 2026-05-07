import { Router } from "express";
import controller from "./controller.mts";
import authMiddleware, {
  requireRole,
  requireSystemAdmin,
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
  asyncHandler(controller.getApprovalAdminOptions),
);

router.get(
  "/my",
  requireRole("SUPER_ADMIN", "TECHNICIAN"),
  validate(MyExpenseListQueryDto, "query"),
  asyncHandler(controller.getMyExpenses),
);

router.get(
  "/",
  requireRole("SUPER_ADMIN"),
  validate(ExpenseListQueryDto, "query"),
  asyncHandler(controller.getAllExpenses),
);

router.get(
  "/:id",
  requireRole("SUPER_ADMIN", "TECHNICIAN"),
  validate(IdParamDto, "params"),
  asyncHandler(controller.getById),
);

router.post(
  "/",
  requireRole("SUPER_ADMIN", "TECHNICIAN"),
  uploadRateLimiter,
  receiptUploadMiddleware(),
  validate(CreateExpenseDto),
  asyncHandler(controller.create),
);

router.patch(
  "/:id",
  requireRole("SUPER_ADMIN", "TECHNICIAN"),
  uploadRateLimiter,
  receiptUploadMiddleware(),
  validate(IdParamDto, "params"),
  validate(UpdateExpenseDto),
  asyncHandler(controller.update),
);

router.patch(
  "/:id/approve",
  requireRole("SUPER_ADMIN"),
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
