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
  expenseDocumentUploadMiddleware,
  uploadRateLimiter,
} from "@/middlewares/upload.mts";
import {
  CreateExpenseDto,
  UpdateExpenseDto,
  ExpenseListQueryDto,
  MyExpenseListQueryDto,
  IdParamDto,
  CreateExpenseCommentDto,
  SubmitExpenseDto,
  AssigneeSearchQueryDto,
  AcceptExpenseDto,
  ForwardExpenseDto,
  RejectReviewExpenseDto,
  FinalApproveExpenseDto,
  PaymentCloseExpenseDto,
  AssignPaymentExpenseDto,
  SendToSaExpenseDto,
  CancelCloseExpenseDto,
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
  "/assignee-options",
  requireRole("SUPER_ADMIN", "TECHNICIAN"),
  requireModulePermission(AppModule.EXPENSES, "view"),
  validate(AssigneeSearchQueryDto, "query"),
  asyncHandler(controller.searchAssignees),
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
  "/:id/comments",
  requireRole("SUPER_ADMIN", "TECHNICIAN"),
  requireModulePermission(AppModule.EXPENSES, "view"),
  validate(IdParamDto, "params"),
  asyncHandler(controller.getComments),
);

router.post(
  "/:id/comments",
  requireRole("SUPER_ADMIN", "TECHNICIAN"),
  requireModulePermission(AppModule.EXPENSES, "view"),
  validate(IdParamDto, "params"),
  validate(CreateExpenseCommentDto),
  asyncHandler(controller.addComment),
);

router.get(
  "/:id/attachments",
  requireRole("SUPER_ADMIN", "TECHNICIAN"),
  requireModulePermission(AppModule.EXPENSES, "view"),
  validate(IdParamDto, "params"),
  asyncHandler(controller.getAttachments),
);

router.post(
  "/:id/attachments",
  requireRole("SUPER_ADMIN", "TECHNICIAN"),
  requireModulePermission(AppModule.EXPENSES, "view"),
  validate(IdParamDto, "params"),
  uploadRateLimiter,
  expenseDocumentUploadMiddleware(),
  asyncHandler(controller.addAttachments),
);

router.get(
  "/:id/history",
  requireRole("SUPER_ADMIN", "TECHNICIAN"),
  requireModulePermission(AppModule.EXPENSES, "view"),
  validate(IdParamDto, "params"),
  asyncHandler(controller.getHistory),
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

router.post(
  "/:id/submit",
  requireRole("SUPER_ADMIN", "TECHNICIAN"),
  requireModulePermission(AppModule.EXPENSES, "create"),
  validate(IdParamDto, "params"),
  validate(SubmitExpenseDto),
  asyncHandler(controller.submit),
);

router.post(
  "/:id/cancel",
  requireRole("SUPER_ADMIN", "TECHNICIAN"),
  requireModulePermission(AppModule.EXPENSES, "create"),
  validate(IdParamDto, "params"),
  asyncHandler(controller.cancel),
);

router.post(
  "/:id/accept",
  requireRole("SUPER_ADMIN", "TECHNICIAN"),
  requireModulePermission(AppModule.EXPENSES, "view"),
  validate(IdParamDto, "params"),
  validate(AcceptExpenseDto),
  asyncHandler(controller.accept),
);

router.post(
  "/:id/forward",
  requireRole("SUPER_ADMIN", "TECHNICIAN"),
  requireModulePermission(AppModule.EXPENSES, "view"),
  validate(IdParamDto, "params"),
  validate(ForwardExpenseDto),
  asyncHandler(controller.forward),
);

router.post(
  "/:id/reject-review",
  requireRole("SUPER_ADMIN", "TECHNICIAN"),
  requireModulePermission(AppModule.EXPENSES, "view"),
  validate(IdParamDto, "params"),
  validate(RejectReviewExpenseDto),
  asyncHandler(controller.rejectReview),
);

router.post(
  "/:id/final-approve",
  requireRole("SUPER_ADMIN"),
  requireSystemAdmin,
  requireModulePermission(AppModule.EXPENSES, "approve"),
  validate(IdParamDto, "params"),
  validate(FinalApproveExpenseDto),
  asyncHandler(controller.finalApprove),
);

router.post(
  "/:id/payment-close",
  requireRole("SUPER_ADMIN"),
  requireModulePermission(AppModule.EXPENSES, "view"),
  validate(IdParamDto, "params"),
  validate(PaymentCloseExpenseDto),
  asyncHandler(controller.paymentClose),
);

router.post(
  "/:id/assign-payment",
  requireRole("SUPER_ADMIN"),
  requireSystemAdmin,
  requireModulePermission(AppModule.EXPENSES, "approve"),
  validate(IdParamDto, "params"),
  validate(AssignPaymentExpenseDto),
  asyncHandler(controller.assignPayment),
);

router.post(
  "/:id/send-to-sa",
  requireRole("SUPER_ADMIN"),
  requireModulePermission(AppModule.EXPENSES, "approve"),
  validate(IdParamDto, "params"),
  validate(SendToSaExpenseDto),
  asyncHandler(controller.sendToSa),
);

router.post(
  "/:id/cancel-close",
  requireRole("SUPER_ADMIN"),
  requireSystemAdmin,
  requireModulePermission(AppModule.EXPENSES, "approve"),
  validate(IdParamDto, "params"),
  validate(CancelCloseExpenseDto),
  asyncHandler(controller.cancelClose),
);

router.delete(
  "/:id",
  requireRole("SUPER_ADMIN"),
  requireSystemAdmin,
  validate(IdParamDto, "params"),
  asyncHandler(controller.delete),
);

export default router;
