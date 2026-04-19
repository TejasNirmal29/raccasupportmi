// src/modules/reminder/router.mts

import { Router } from "express";
import authenticate from "@/middlewares/authMiddleware.mts";
import { validate } from "@/lib/validator.mts";
import asyncHandler from "@/lib/asyncHandler.mts";
import { ReminderListQueryDto } from "./dto.mts";
import reminderController from "./controller.mts";

const router = Router();

// Both SUPER_ADMIN and TECHNICIAN must be authenticated.
// Role-based scoping is handled inside the service.
router.use(authenticate);

// GET /api/reminders?page=1&limit=20&search=
router.get(
  "/",
  validate(ReminderListQueryDto, "query"),
  asyncHandler(reminderController.getReminders),
);

// GET /api/reminders/count   ← bell-badge count
router.get("/count", asyncHandler(reminderController.getCount));

export default router;
