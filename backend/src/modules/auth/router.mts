import { Router } from "express";
import authController from "./controller.mts";
import authMiddleware, {
  requireRole,
  requireSystemAdmin,
} from "@/middlewares/authMiddleware.mts";
import { validate } from "@/lib/validator.mts";
import { authRateLimiter } from "@/middlewares/rate-limit.middleware.mts";
import asyncHandler from "@/lib/asyncHandler.mts";
import {
  LoginDto,
  ClockInDto,
  ClockOutDto,
  ForgotPasswordDto,
  ResetPasswordDto,
  ChangePasswordDto,
  MfaVerifyDto,
  MfaConfirmSetupDto,
  MfaDisableDto,
  MfaRegenerateBackupDto,
  MfaAdminResetDto,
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
// POST /auth/technician/clock-in  (public, accepts credentials + GPS)
router.post(
  "/technician/clock-in",
  authRateLimiter,
  validate(ClockInDto),
  asyncHandler(authController.clockInTechnician),
);

// POST /auth/mfa/verify — complete login/clock-in after TOTP
router.post(
  "/mfa/verify",
  authRateLimiter,
  validate(MfaVerifyDto),
  asyncHandler(authController.verifyMfa),
);

// MFA management (authenticated)
router.get(
  "/mfa/status",
  authMiddleware,
  requireRole("SUPER_ADMIN", "TECHNICIAN"),
  asyncHandler(authController.mfaStatus),
);
router.post(
  "/mfa/setup/start",
  authMiddleware,
  requireRole("SUPER_ADMIN", "TECHNICIAN"),
  authRateLimiter,
  asyncHandler(authController.mfaSetupStart),
);
router.post(
  "/mfa/setup/confirm",
  authMiddleware,
  requireRole("SUPER_ADMIN", "TECHNICIAN"),
  authRateLimiter,
  validate(MfaConfirmSetupDto),
  asyncHandler(authController.mfaSetupConfirm),
);
router.post(
  "/mfa/disable",
  authMiddleware,
  requireRole("SUPER_ADMIN", "TECHNICIAN"),
  authRateLimiter,
  validate(MfaDisableDto),
  asyncHandler(authController.mfaDisable),
);
router.post(
  "/mfa/backup-codes/regenerate",
  authMiddleware,
  requireRole("SUPER_ADMIN", "TECHNICIAN"),
  authRateLimiter,
  validate(MfaRegenerateBackupDto),
  asyncHandler(authController.mfaRegenerateBackup),
);
router.post(
  "/mfa/admin-reset",
  authMiddleware,
  requireSystemAdmin,
  authRateLimiter,
  validate(MfaAdminResetDto),
  asyncHandler(authController.mfaAdminReset),
);

// POST /auth/technician/clock-out  (protected — technician JWT + GPS)
router.post(
  "/technician/clock-out",
  authMiddleware,
  requireRole("TECHNICIAN"),
  validate(ClockOutDto),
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

// POST /auth/logout (protected — revokes the current device session)
router.post(
  "/logout",
  authMiddleware,
  asyncHandler(authController.logout),
);

// POST /auth/logout-all (protected — revokes all sessions for the actor)
router.post(
  "/logout-all",
  authMiddleware,
  asyncHandler(authController.logoutAll),
);

// GET /auth/admin/permissions — module grants for current admin
router.get(
  "/admin/permissions",
  authMiddleware,
  requireRole("SUPER_ADMIN"),
  asyncHandler(authController.getAdminPermissions),
);

// GET /auth/me/permissions — effective grants for admin or technician
router.get(
  "/me/permissions",
  authMiddleware,
  requireRole("SUPER_ADMIN", "TECHNICIAN"),
  asyncHandler(authController.getMyPermissions),
);

export default router;
