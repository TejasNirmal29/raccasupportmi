import BcryptService from "@/lib/brcypt.mts";
import JWTService, {
  TokenExpiredAuthError,
  TokenInvalidAuthError,
} from "@/lib/jwt.mts";
import MailerService from "@/lib/nodeMailerService.mts";
import { AppError } from "@/middlewares/error.middleware.mts";
import AuditService from "@/utils/audit.service.mts";
import { AuditAction } from "@prisma/client.ts";
import authRepository from "./repository.mts";
import { buildGreeting } from "./greeting.mts";
import type {
  LoginResult,
  TechnicianLoginResult,
  ForgotPasswordResult,
  ResetPasswordResult,
  ChangePasswordResult,
  ClockOutResult,
  IAdminAuthUser,
} from "./interface.mts";
import type {
  LoginDtoType,
  ForgotPasswordDtoType,
  ResetPasswordDtoType,
  ChangePasswordDtoType,
} from "./dto.mts";
import type { JWTPayload } from "@/lib/jwt.mts";

function getResetBaseUrl(): string {
  return (
    process.env.FRONTEND_RESET_PASSWORD_URL ??
    "https://app.example.com/reset-password"
  );
}

class AuthService {
  // ── Technician clock-in (public endpoint, accepts credentials) ──────────────

  async clockInTechnician(
    dto: LoginDtoType,
    ip?: string,
  ): Promise<TechnicianLoginResult> {
    const tech = await authRepository.findTechnicianByEmail(dto.email);
    if (!tech) throw new AppError("Invalid credentials", 401);
    if (!tech.isActive)
      throw new AppError("Technician account is inactive", 403);

    const valid = await BcryptService.comparePassword(
      dto.password,
      tech.passwordHash,
    );
    if (!valid) throw new AppError("Invalid credentials", 401);

    // Upsert today's clock log (create if absent, no-op if already exists)
    const clockLog = await authRepository.upsertTodayClockLog(tech.id);

    // clockedIn = there is still an OPEN log (clockOut is null)
    const openLog = await authRepository.findOpenClockLogForToday(tech.id);
    const clockedIn = !!openLog;

    const tokenVersion = await authRepository.incrementTechnicianTokenVersion(
      tech.id,
    );
    const token = JWTService.sign({
      id: tech.id,
      role: tech.role,
      name: tech.fullName,
      isSystemAdmin: false,
      superAdminLevel: null,
      tokenVersion,
    });

    void AuditService.log({
      action: AuditAction.LOGIN,
      entityType: "Technician",
      entityId: tech.id,
      performedById: tech.id,
      detail: { portal: "TECHNICIAN", action: "CLOCK_IN" },
      ipAddress: ip,
    }).catch(console.error);

    return {
      token,
      user: {
        id: tech.id,
        techId: tech.techId,
        name: tech.fullName,
        role: tech.role,
      },
      clockLog,
      clockedIn, // ✅ true only when clockOut is still null
    };
  }

  // ── Super Admin login ───────────────────────────────────────────────────────

  async loginAsSuperAdmin(
    dto: LoginDtoType,
    ip?: string,
  ): Promise<LoginResult> {
    const user = await authRepository.findUserByIdentity(dto.email);

    if (!user || user.role !== "SUPER_ADMIN") {
      throw new AppError("Invalid credentials", 401);
    }
    if (!user.isActive) throw new AppError("Account is deactivated", 403);

    const valid = await BcryptService.comparePassword(
      dto.password,
      user.passwordHash,
    );
    if (!valid) throw new AppError("Invalid credentials", 401);

    const tokenVersion = await authRepository.incrementUserTokenVersion(
      user.id,
    );

    const token = JWTService.sign({
      id: user.id,
      role: user.role,
      superAdminLevel: user.superAdminLevel ?? null,
      name: user.name,
      isSystemAdmin: user.isSystemAdmin,
      tokenVersion,
    });

    void AuditService.log({
      action: AuditAction.LOGIN,
      entityType: "User",
      entityId: user.id,
      performedById: user.id,
      detail: { portal: "SUPER_ADMIN", tokenVersion },
      ipAddress: ip,
    }).catch(console.error);

    const { passwordHash: _, ...safeUser } = user;

    return {
      token,
      user: { ...safeUser, tokenVersion } as IAdminAuthUser,
      greeting: buildGreeting(user.name),
    };
  }

  // ── Technician login + clock-in ─────────────────────────────────────────────

  async loginAsTechnician(
    dto: LoginDtoType,
    ip?: string,
  ): Promise<TechnicianLoginResult> {
    const tech = await authRepository.findTechnicianByEmail(dto.email);
    if (!tech) throw new AppError("Invalid credentials", 401);
    if (!tech.isActive)
      throw new AppError("Technician account is inactive", 403);

    const valid = await BcryptService.comparePassword(
      dto.password,
      tech.passwordHash,
    );
    if (!valid) throw new AppError("Invalid credentials", 401);

    // Upsert today's clock log (create if absent, no-op if already exists)
    const clockLog = await authRepository.upsertTodayClockLog(tech.id);

    // clockedIn = there is still an OPEN log (clockOut is null)
    // This correctly returns false if the technician already clocked out today
    const openLog = await authRepository.findOpenClockLogForToday(tech.id);
    const clockedIn = !!openLog;

    const tokenVersion = await authRepository.incrementTechnicianTokenVersion(
      tech.id,
    );
    const token = JWTService.sign({
      id: tech.id,
      role: tech.role,
      name: tech.fullName,
      isSystemAdmin: false,
      superAdminLevel: null,
      tokenVersion,
    });

    void AuditService.log({
      action: AuditAction.LOGIN,
      entityType: "Technician",
      entityId: tech.id,
      performedById: tech.id,
      detail: { portal: "TECHNICIAN", tokenVersion, action: "CLOCK_IN" },
      ipAddress: ip,
    }).catch(console.error);

    return {
      token,
      user: {
        id: tech.id,
        techId: tech.techId,
        name: tech.fullName,
        role: tech.role,
      },
      clockLog,
      clockedIn, // ✅ true only when clockOut is still null
    };
  }

  // ── Technician clock-out ────────────────────────────────────────────────────

  async clockOutTechnician(
    technicianId: string,
    ip?: string,
  ): Promise<ClockOutResult> {
    const openLog = await authRepository.findOpenClockLogForToday(technicianId);
    if (!openLog)
      throw new AppError("No active clock-in session found for today", 400);

    const { clockIn, clockOut } = await authRepository.setClockOut(openLog.id);
    const hoursWorked =
      Math.round(((clockOut.getTime() - clockIn.getTime()) / 3_600_000) * 100) /
      100;

    void AuditService.log({
      action: AuditAction.CLOCK_OUT,
      entityType: "Technician",
      entityId: technicianId,
      performedById: technicianId,
      detail: { clockIn, clockOut, hoursWorked },
      ipAddress: ip,
    }).catch(console.error);

    return { clockOut, hoursWorked };
  }

  // ── Forgot password ─────────────────────────────────────────────────────────

  async forgotPassword(
    dto: ForgotPasswordDtoType,
  ): Promise<ForgotPasswordResult> {
    const user = await authRepository.findUserByIdentity(dto.email);

    if (!user || !user.isActive) {
      return { message: "If that email exists, a reset link has been sent." };
    }

    const token = JWTService.signPasswordResetToken({
      userId: user.id as string,
      email: user.email,
    });
    const link = `${getResetBaseUrl()}?token=${token}`;
    const transporter = await MailerService.createTransporter();
    void transporter
      .sendMail({
        to: user.email,
        subject: "Password Reset Request",
        text: `Hello ${user.name},\n\nYou can reset your password using the following link:\n${link}\n\nIf you did not request this, please ignore this email.\n\nBest regards,\nSupport Team`,
      })
      .catch((err) => {
        console.error("Failed to send password reset email:", err);
      });

    return { message: "If that email exists, a reset link has been sent." };
  }

  // ── Reset password ──────────────────────────────────────────────────────────

  async resetPassword(dto: ResetPasswordDtoType): Promise<ResetPasswordResult> {
    let payload: { sub: string; email: string; type: "password_reset" };
    try {
      payload = JWTService.verifyPasswordResetToken(dto.token);
    } catch (err) {
      if (
        err instanceof TokenExpiredAuthError ||
        err instanceof TokenInvalidAuthError
      ) {
        throw new AppError("Invalid or expired reset token", 401);
      }
      throw err;
    }

    const user = await authRepository.findUserById(payload.email);
    if (!user || user.id !== payload.sub) {
      throw new AppError("Invalid reset request", 400);
    }

    const sameAsOld = await BcryptService.comparePassword(
      dto.password,
      user.passwordHash,
    );
    if (sameAsOld) {
      throw new AppError(
        "New password must be different from current password",
        400,
      );
    }

    const newHash = await BcryptService.hashPassword(dto.password);
    await authRepository.updateUserPasswordAndRotateToken(user.id, newHash);

    return { message: "Password reset successful" };
  }

  // ── Change password ─────────────────────────────────────────────────────────

  async changePassword(
    dto: ChangePasswordDtoType,
    actor: JWTPayload,
    ip?: string,
  ): Promise<ChangePasswordResult> {
    const user = await authRepository.findUserById(actor.id);
    if (!user) throw new AppError("User not found", 404);

    const valid = await BcryptService.comparePassword(
      dto.currentPassword,
      user.passwordHash,
    );
    if (!valid) throw new AppError("Current password is incorrect", 400);

    if (dto.currentPassword === dto.password) {
      throw new AppError("New password must differ from current password", 400);
    }

    const passwordHash = await BcryptService.hashPassword(dto.password);
    await authRepository.updateUserPasswordAndRotateToken(
      user.id,
      passwordHash,
    );

    void AuditService.log({
      action: AuditAction.LOGIN,
      entityType: "User",
      entityId: user.id,
      performedById: user.id,
      detail: { action: "PASSWORD_CHANGED" },
      ipAddress: ip,
    }).catch(console.error);

    return { message: "Password changed successfully. Please log in again." };
  }
}

export default new AuthService();
