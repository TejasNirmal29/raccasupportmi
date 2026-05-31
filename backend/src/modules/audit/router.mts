import { Router } from "express";
import authMiddleware, {
  requireSystemAdmin,
} from "@/middlewares/authMiddleware.mts";
import asyncHandler from "@/lib/asyncHandler.mts";
import { validate } from "@/lib/validator.mts";
import auditController from "./controller.mts";
import { AuditLogListQueryDto, IdParamDto } from "./dto.mts";

const router = Router();

router.use(authMiddleware, requireSystemAdmin);

router.get(
  "/",
  validate(AuditLogListQueryDto, "query"),
  asyncHandler(auditController.getAuditLogs),
);

router.get(
  "/:id",
  validate(IdParamDto, "params"),
  asyncHandler(auditController.getAuditLogById),
);

export default router;
