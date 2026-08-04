import { Router } from "express";
import { AppModule } from "@prisma/client.ts";
import authMiddleware, {
  requireRole,
  requireModulePermission,
} from "@/middlewares/authMiddleware.mts";
import asyncHandler from "@/lib/asyncHandler.mts";
import { validate } from "@/lib/validator.mts";
import auditController from "./controller.mts";
import { AuditLogListQueryDto, IdParamDto } from "./dto.mts";

const router = Router();

router.use(authMiddleware);
router.use(requireRole("SUPER_ADMIN"));
router.use(requireModulePermission(AppModule.AUDIT, "view"));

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
