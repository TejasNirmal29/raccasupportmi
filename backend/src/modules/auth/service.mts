// src/modules/auth/service.mts
import BcryptService from "@/lib/brcypt.mts";
import JWTService, {
  TokenExpiredAuthError,
  TokenInvalidAuthError,
} from "@/lib/jwt.mts";
import MailerService from "@/lib/nodeMailerService.mts";
import { AppError } from "@/middlewares/error.middleware.mts";
import AuditService from "@/utils/audit.service.mts";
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
  IAuthUserWithPassword,
  ITechnicianAuthUserWithPassword,
} from "./interface.mts";
import type {
  LoginDtoType,
  ForgotPasswordDtoType,
  ResetPasswordDtoType,
  ChangePasswordDtoType,
} from "./dto.mts";
import type { JWTPayload } from "@/lib/jwt.mts";
import { AuditAction, ActorType } from "@prisma/client.ts";

function getResetBaseUrl(): string {
  return (
    process.env.FRONTEND_RESET_PASSWORD_URL ||
    `${process.env.FRONTEND_BASE_URL}/reset-password` ||
    "https://supportmi.raccasupport.com/reset-password"
  );
}

class AuthService {
  // ── Technician clock-in (public endpoint, accepts credentials) ──────────────
  //
  // This endpoint is for the clock-in terminal / kiosk flow — it validates
  // credentials and creates a clock log for today if one doesn't exist yet.
  // If the technician already clocked in (and out) today, the upsert is a
  // no-op and we reflect the current state in `clockedIn`.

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

    // Create today's clock log if absent; no-op if it already exists
    await authRepository.upsertTodayClockLog(tech.id);

    // clockedIn = an OPEN log exists (clockOut still null)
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

    // Only log CLOCK_IN when the log is still open (i.e. a fresh clock-in occurred)
    if (clockedIn) {
      void AuditService.log({
        action: AuditAction.CLOCK_IN,
        entityType: "Technician",
        entityId: tech.id,
        actorName: tech.fullName,
        actorType: ActorType.TECHNICIAN,
        performedByTechId: tech.id,
        detail: { portal: "TECHNICIAN_KIOSK", tokenVersion },
        ipAddress: ip,
      }).catch(console.error);
    } else {
      // Already clocked out today — just log a login, not a clock-in
      void AuditService.log({
        action: AuditAction.LOGIN,
        entityType: "Technician",
        entityId: tech.id,
        actorName: tech.fullName,
        actorType: ActorType.TECHNICIAN,
        performedByTechId: tech.id,
        detail: {
          portal: "TECHNICIAN_KIOSK",
          note: "already_clocked_out_today",
          tokenVersion,
        },
        ipAddress: ip,
      }).catch(console.error);
    }

    return {
      token,
      user: {
        id: tech.id,
        techId: tech.techId,
        name: tech.fullName,
        role: tech.role,
      },
      clockLog: openLog
        ? { id: openLog.id, clockIn: openLog.clockIn, date: openLog.date }
        : undefined,
      clockedIn,
    };
  }

  // ── Super Admin login ───────────────────────────────────────────────────────

  async loginAsSuperAdmin(
    dto: LoginDtoType,
    ip?: string,
  ): Promise<LoginResult> {
    const user = await authRepository.findUserByIdentity(dto.email);

    if (!user || user.role !== "SUPER_ADMIN")
      throw new AppError("Invalid credentials", 401);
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
      actorName: user.name,
      actorType: ActorType.USER,
      performedByUserId: user.id,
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

  // ── Technician app login ────────────────────────────────────────────────────
  //
  // This is the mobile app login — it does NOT create a clock log.
  // Clock-in is a separate intentional action in the app.
  // Audit action is LOGIN, not CLOCK_IN.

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

    // Reflect current clock state so the app can show the right UI on launch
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

    // ✅ LOGIN — not CLOCK_IN; no clock log is created here
    void AuditService.log({
      action: AuditAction.LOGIN,
      entityType: "Technician",
      entityId: tech.id,
      actorName: tech.fullName,
      actorType: ActorType.TECHNICIAN,
      performedByTechId: tech.id,
      detail: { portal: "TECHNICIAN_APP", tokenVersion },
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
      clockedIn,
    };
  }

  // ── Technician clock-out ────────────────────────────────────────────────────

  async clockOutTechnician(
    technicianId: string,
    actor: JWTPayload,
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
      actorName: actor.name,
      actorType: ActorType.TECHNICIAN,
      performedByTechId: technicianId,
      detail: { clockIn, clockOut, hoursWorked },
      ipAddress: ip,
    }).catch(console.error);

    return { clockOut, hoursWorked };
  }

  // ── Forgot password ─────────────────────────────────────────────────────────

  async forgotPassword(
    dto: ForgotPasswordDtoType,
  ): Promise<ForgotPasswordResult> {
    const SAFE_MSG = "If that email exists, a reset link has been sent.";
    const transporter = await MailerService.createTransporter();

    // Try User first, then Technician
    const user = await authRepository.findUserByIdentity(dto.email);
    const tech = !user
      ? await authRepository.findTechnicianByEmailForReset(dto.email)
      : null;

    const actor = user ?? tech;
    const isAccountActive = !!actor && actor.isActive;

    if (isAccountActive) {
      // ✅ Account exists and is active — send reset link
      const isUser = !!user;
      const token = JWTService.signPasswordResetToken({
        userId: actor.id,
        email: actor.email,
        actorType: isUser ? "USER" : "TECHNICIAN",
      });

      const link = `${getResetBaseUrl()}?token=${token}`;
      const name = isUser
        ? (actor as IAuthUserWithPassword).name
        : (actor as ITechnicianAuthUserWithPassword).fullName;

      void transporter
        .sendMail({
          from: `"Racca SupportMI" <${process.env.SMTP_USER}>`,
          to: actor.email,
          subject: "Password Reset Request — Racca SupportMI",
          html: `<p>Hello <strong>${name}</strong>,</p>
<p>You requested a password reset. Click the link below to proceed:</p>
<p><a href="${link}">${link}</a></p>
<p>This link expires in 15 minutes. If you did not request this, please ignore this email.</p>
<p>Best regards,<br/>Racca SupportMI Support Team</p>`,
          text:
            `Hello ${name},\n\n` +
            `You can reset your password using the following link:\n${link}\n\n` +
            `This link expires in 15 minutes. If you did not request this, please ignore this email.\n\n` +
            `Best regards,\nRacca SupportMI Support Team`,
        })
        .then(() => {
          console.log(`[MAIL]  Password reset email sent to ${actor.email}`);
        })
        .catch((err) =>
          console.error(
            `[MAIL]  Failed to send password reset email to ${actor.email}:`,
            err.message,
          ),
        );
    } else {
      // ❌ Account not found or inactive — send generic message (prevents enumeration)
      void transporter
        .sendMail({
          from: `"Racca SupportMI" <${process.env.SMTP_USER}>`,
          to: dto.email,
          subject: "Password Reset Request — Racca SupportMI",
          html: `<p>Hello,</p>
<p>We received a password reset request for this email address.</p>
<p>If this email is associated with an account, you will receive a reset link shortly.</p>
<p>If you did not request this, you can safely ignore this email.</p>
<p>Best regards,<br/>Racca SupportMI Support Team</p>`,
          text:
            `Hello,\n\n` +
            `We received a password reset request for this email address.\n\n` +
            `If this email is associated with an account, you will receive a reset link shortly.\n\n` +
            `If you did not request this, you can safely ignore this email.\n\n` +
            `Best regards,\nRacca SupportMI Support Team`,
        })
        .then(() => {
          console.log(
            `[MAIL] ℹ️  Password reset confirmation email sent to ${dto.email}`,
          );
        })
        .catch((err) =>
          console.error(
            `[MAIL] ❌ Failed to send password reset confirmation to ${dto.email}:`,
            err.message,
          ),
        );
    }

    return { message: SAFE_MSG };
  }

  async resetPassword(dto: ResetPasswordDtoType): Promise<ResetPasswordResult> {
    let payload: {
      sub: string;
      email: string;
      type: "password_reset";
      actorType: "USER" | "TECHNICIAN";
    };
    try {
      payload = JWTService.verifyPasswordResetToken(
        dto.token,
      ) as typeof payload;
    } catch (err) {
      if (
        err instanceof TokenExpiredAuthError ||
        err instanceof TokenInvalidAuthError
      ) {
        throw new AppError("Invalid or expired reset token", 401);
      }
      throw err;
    }

    const actorType = payload.actorType ?? "USER"; // fallback for old tokens

    if (actorType === "TECHNICIAN") {
      const tech = await authRepository.findTechnicianById(payload.sub);
      if (!tech || tech.id !== payload.sub)
        throw new AppError("Invalid reset request", 400);

      const sameAsOld = await BcryptService.comparePassword(
        dto.password,
        tech.passwordHash,
      );
      if (sameAsOld)
        throw new AppError(
          "New password must be different from current password",
          400,
        );

      const newHash = await BcryptService.hashPassword(dto.password);
      await authRepository.updateTechnicianPasswordAndRotateToken(
        tech.id,
        newHash,
      );
    } else {
      const user = await authRepository.findUserById(payload.sub);
      if (!user || user.id !== payload.sub)
        throw new AppError("Invalid reset request", 400);

      const sameAsOld = await BcryptService.comparePassword(
        dto.password,
        user.passwordHash,
      );
      if (sameAsOld)
        throw new AppError(
          "New password must be different from current password",
          400,
        );

      const newHash = await BcryptService.hashPassword(dto.password);
      await authRepository.updateUserPasswordAndRotateToken(user.id, newHash);
    }

    return { message: "Password reset successful" };
  }

  // ── Change password ─────────────────────────────────────────────────────────

  async changePassword(
    dto: ChangePasswordDtoType,
    actor: JWTPayload,
    ip?: string,
  ): Promise<ChangePasswordResult> {
    const isTechnician = actor.role === "TECHNICIAN";
    console.log(
      "Changing password for",
      actor.name,
      "as",
      isTechnician ? "TECHNICIAN" : "USER",
    );

    if (isTechnician) {
      const tech = await authRepository.findTechnicianById(actor.id);
      if (!tech) throw new AppError("Technician not found", 404);

      const valid = await BcryptService.comparePassword(
        dto.currentPassword,
        tech.passwordHash,
      );
      if (!valid) throw new AppError("Current password is incorrect", 400);

      if (dto.currentPassword === dto.password)
        throw new AppError(
          "New password must differ from current password",
          400,
        );

      const passwordHash = await BcryptService.hashPassword(dto.password);
      await authRepository.updateTechnicianPasswordAndRotateToken(
        tech.id,
        passwordHash,
      );

      void AuditService.log({
        action: AuditAction.TECHNICIAN_UPDATED,
        entityType: "Technician",
        entityId: tech.id,
        actorName: tech.fullName,
        actorType: ActorType.TECHNICIAN,
        performedByTechId: tech.id,
        detail: { action: "PASSWORD_CHANGED" },
        ipAddress: ip,
      }).catch(console.error);
    } else {
      const user = await authRepository.findUserById(actor.id);
      if (!user) throw new AppError("User not found", 404);

      const valid = await BcryptService.comparePassword(
        dto.currentPassword,
        user.passwordHash,
      );
      if (!valid) throw new AppError("Current password is incorrect", 400);

      if (dto.currentPassword === dto.password)
        throw new AppError(
          "New password must differ from current password",
          400,
        );

      const passwordHash = await BcryptService.hashPassword(dto.password);
      await authRepository.updateUserPasswordAndRotateToken(
        user.id,
        passwordHash,
      );

      void AuditService.log({
        action: AuditAction.ADMIN_UPDATED,
        entityType: "User",
        entityId: user.id,
        actorName: user.name,
        actorType: ActorType.USER,
        performedByUserId: user.id,
        detail: { action: "PASSWORD_CHANGED" },
        ipAddress: ip,
      }).catch(console.error);
    }

    return { message: "Password changed successfully. Please log in again." };
  }
}

export default new AuthService();
