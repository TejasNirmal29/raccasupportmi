// src/modules/reminder/router.mts

import { Router } from "express";
import { AppModule } from "@prisma/client.ts";
import authenticate, {
  requireRole,
  requireModulePermission,
} from "@/middlewares/authMiddleware.mts";
import { validate } from "@/lib/validator.mts";
import asyncHandler from "@/lib/asyncHandler.mts";
import { ReminderListQueryDto } from "./dto.mts";
import reminderController from "./controller.mts";

const router = Router();

router.use(authenticate);

router.get(
  "/",
  requireRole("SUPER_ADMIN", "TECHNICIAN"),
  requireModulePermission(AppModule.REMINDERS, "view"),
  validate(ReminderListQueryDto, "query"),
  asyncHandler(reminderController.getReminders),
);

router.get(
  "/count",
  requireRole("SUPER_ADMIN", "TECHNICIAN"),
  requireModulePermission(AppModule.REMINDERS, "view"),
  asyncHandler(reminderController.getCount),
);

export default router;
