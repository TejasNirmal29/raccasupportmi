// src/modules/attendance/router.mts
import { Router } from "express";
import { AppModule } from "@prisma/client.ts";
import controller from "./controller.mts";
import authMiddleware, {
  requireRole,
  requireModulePermission,
} from "@/middlewares/authMiddleware.mts";
import { validate } from "@/lib/validator.mts";
import asyncHandler from "@/lib/asyncHandler.mts";
import {
  EveningClockOutDto,
  MorningClockInDto,
  MyAttendanceHistoryQueryDto,
  UpdateAttendanceSettingsDto,
  VisitClockInDto,
} from "./dto.mts";

const router = Router();
router.use(authMiddleware);

router.get(
  "/settings",
  requireRole("SUPER_ADMIN"),
  requireModulePermission(AppModule.ATTENDANCE, "view"),
  asyncHandler(controller.getSettings),
);

router.patch(
  "/settings",
  requireRole("SUPER_ADMIN"),
  requireModulePermission(AppModule.ATTENDANCE, "edit"),
  validate(UpdateAttendanceSettingsDto),
  asyncHandler(controller.updateSettings),
);

router.use(requireRole("TECHNICIAN"));

router.get(
  "/me/today",
  requireModulePermission(AppModule.ATTENDANCE, "view"),
  asyncHandler(controller.getToday),
);

router.get(
  "/me",
  requireModulePermission(AppModule.ATTENDANCE, "view"),
  validate(MyAttendanceHistoryQueryDto, "query"),
  asyncHandler(controller.getHistory),
);

router.post(
  "/me/morning-clock-in",
  requireModulePermission(AppModule.ATTENDANCE, "view"),
  validate(MorningClockInDto),
  asyncHandler(controller.morningClockIn),
);

router.post(
  "/me/visit-clock-in",
  requireModulePermission(AppModule.ATTENDANCE, "view"),
  validate(VisitClockInDto),
  asyncHandler(controller.visitClockIn),
);

router.post(
  "/me/evening-clock-out",
  requireModulePermission(AppModule.ATTENDANCE, "view"),
  validate(EveningClockOutDto),
  asyncHandler(controller.eveningClockOut),
);

export default router;
