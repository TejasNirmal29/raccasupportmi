import { Router } from "express";
import authController from "./controller.mts";
import authMiddleware, { requireRole } from "@/middlewares/authMiddleware.mts";
import { validate } from "@/lib/validator.mts";
import { authRateLimiter } from "@/middlewares/rate-limit.middleware.mts";
import asyncHandler from "@/lib/asyncHandler.mts";
import {
  LoginDto,
  ForgotPasswordDto,
  ResetPasswordDto,
  ChangePasswordDto,
} from "./dto.mts";

const router = Router();

// POST /auth/admin/login
router.post(
  "/admin/login",
  authRateLimiter,
  validate(LoginDto),
  asyncHandler(authController.loginAsSuperAdmin),
);

// POST /auth/technician/login  (login + clock-in)
router.post(
  "/technician/login",
  authRateLimiter,
  validate(LoginDto),
  asyncHandler(authController.loginAsTechnician),
);
// POST /auth/technician/clock-in  (public, accepts credentials)
router.post(
  "/technician/clock-in",
  authRateLimiter,
  validate(LoginDto),
  asyncHandler(authController.clockInTechnician),
);

// POST /auth/technician/clock-out  (protected — technician JWT)
router.post(
  "/technician/clock-out",
  authMiddleware,
  requireRole("TECHNICIAN"),
  asyncHandler(authController.clockOutTechnician),
);

// POST /auth/forgot-password
router.post(
  "/forgot-password",
  authRateLimiter,
  validate(ForgotPasswordDto),
  asyncHandler(authController.forgotPassword),
);

// POST /auth/reset-password
router.post(
  "/reset-password",
  authRateLimiter,
  validate(ResetPasswordDto),
  asyncHandler(authController.resetPassword),
);

// POST /auth/change-password  (protected)
router.post(
  "/change-password",
  authMiddleware,
  authRateLimiter,
  validate(ChangePasswordDto),
  asyncHandler(authController.changePassword),
);

// POST /auth/logout  (protected — rotates tokenVersion)
router.post(
  "/logout",
  authMiddleware,
  asyncHandler(authController.logout),
);

export default router;
