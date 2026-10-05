// src/modules/auth/service.mts
import BcryptService from "@/lib/brcypt.mts";
import JWTService, {
  TokenExpiredAuthError,
  TokenInvalidAuthError,
} from "@/lib/jwt.mts";
import MailerService from "@/lib/nodeMailerService.mts";
import { AppError } from "@/middlewares/error.middleware.mts";
import AuditService from "@/utils/audit.service.mts";
import { hoursBetween } from "@/utils/attendanceHours.mts";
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
  AdminLoginResponse,
  TechnicianLoginResponse,
} from "./interface.mts";
import type {
  LoginDtoType,
  ClockInDtoType,
  ClockOutDtoType,
  ClockLocationDtoType,
  ForgotPasswordDtoType,
  ResetPasswordDtoType,
  ChangePasswordDtoType,
  MfaVerifyDtoType,
} from "./dto.mts";
import type { JWTPayload } from "@/lib/jwt.mts";
import { AuditAction, ActorType } from "@prisma/client.ts";
import {
  getUserModulePermissions,
  loadResolvedForActor,
  permissionsToArray,
  quotationFlagsFromGrants,
  resolveTechnicianPermissions,
  resolveUserPermissions,
} from "@/lib/module-permissions.mts";
import mfaService from "./mfa.service.mts";
import { serializeBackupHashes } from "@/lib/totp.mts";
import { createAuthSessionId } from "./session.mts";

/** Human-readable password-reset TTL matching PASSWORD_RESET_EXPIRATION (default 15m). */
function passwordResetExpiryCopy(): string {
  const raw = (process.env.PASSWORD_RESET_EXPIRATION ?? "15m").trim();
  const m = /^(\d+)\s*([smhd])$/i.exec(raw);
  if (!m) return raw;
  const n = Number(m[1]);
  const unit = m[2]!.toLowerCase();
  const label =
    unit === "s"
      ? n === 1
        ? "second"
        : "seconds"
      : unit === "m"
        ? n === 1
          ? "minute"
          : "minutes"
        : unit === "h"
          ? n === 1
            ? "hour"
            : "hours"
          : n === 1
            ? "day"
            : "days";
  return `${n} ${label}`;
}

function getResetBaseUrl(): string {
  const explicit = process.env.FRONTEND_RESET_PASSWORD_URL?.trim();
  if (explicit) return explicit;
  const base = process.env.FRONTEND_BASE_URL?.trim();
  if (base) return `${base.replace(/\/$/, "")}/reset-password`;
  return "https://crm.raccainfotech.com/reset-password";
}

class AuthService {
  private async issueSessionToken(payload: JWTPayload): Promise<string> {
    const sid = createAuthSessionId();
    const token = JWTService.sign({ ...payload, sid });
    const verified = JWTService.verify(token);
    if (typeof verified.exp !== "number") {
      throw new Error("Access token is missing its expiration time");
    }
    await authRepository.createSession(
      sid,
      payload,
      new Date(verified.exp * 1000),
    );
    return token;
  }

  // ── Technician clock-in (public endpoint, accepts credentials) ──────────────
  //
  // This endpoint is for the clock-in terminal / kiosk flow — it validates
  // credentials and creates a clock log for today if one doesn't exist yet.
  // If the technician already clocked in (and out) today, the upsert is a
  // no-op and we reflect the current state in `clockedIn`.

  async clockInTechnician(
    dto: ClockInDtoType,
    ip?: string,
  ): Promise<TechnicianLoginResponse> {
    const tech = await authRepository.findTechnicianByEmail(dto.email);
    if (!tech) throw new AppError("Invalid credentials", 401);
    if (!tech.isActive)
      throw new AppError("Technician account is inactive", 403);

    const valid = await BcryptService.comparePassword(
      dto.password,
      tech.passwordHash,
    );
    if (!valid) throw new AppError("Invalid credentials", 401);

    if (mfaService.needsChallenge(tech)) {
      return mfaService.buildChallenge(
        tech.id,
        "TECHNICIAN",
        "clock_in",
        tech.tokenVersion,
      );
    }

    return this.completeTechnicianClockInAfterMfa(tech, ip, dto.location);
  }

  async completeTechnicianClockInAfterMfa(
    tech: ITechnicianAuthUserWithPassword,
    ip?: string,
    location?: ClockLocationDtoType,
  ): Promise<TechnicianLoginResult> {
    if (!location) {
      throw new AppError(
        "Location is required to clock in. Enable GPS and try again.",
        400,
      );
    }

    const clockLog = await authRepository.upsertTodayClockLog(
      tech.id,
      location,
    );

    const openLog = await authRepository.findOpenClockLog(tech.id);
    const clockedIn = !!openLog;

    const tokenVersion = tech.tokenVersion;
    const token = await this.issueSessionToken({
      id: tech.id,
      role: tech.role,
      name: tech.fullName,
      isSystemAdmin: false,
      superAdminLevel: null,
      tokenVersion,
    });

    if (clockLog.created) {
      void AuditService.log({
        action: AuditAction.CLOCK_IN,
        entityType: "Technician",
        entityId: tech.id,
        actorName: tech.fullName,
        actorType: ActorType.TECHNICIAN,
        performedByTechId: tech.id,
        detail: {
          portal: "TECHNICIAN_KIOSK",
          tokenVersion,
          latitude: location.latitude,
          longitude: location.longitude,
          accuracy: location.accuracy ?? null,
        },
        ipAddress: ip,
      }).catch(console.error);
    } else if (clockedIn) {
      void AuditService.log({
        action: AuditAction.LOGIN,
        entityType: "Technician",
        entityId: tech.id,
        actorName: tech.fullName,
        actorType: ActorType.TECHNICIAN,
        performedByTechId: tech.id,
        detail: {
          portal: "TECHNICIAN_KIOSK",
          note: "already_clocked_in_today",
          tokenVersion,
        },
        ipAddress: ip,
      }).catch(console.error);
    } else {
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
        email: tech.email,
        phone: tech.phone,
        role: tech.role,
        quotationCanCreate: Boolean(tech.quotationCanCreate),
        quotationCanEdit: Boolean(tech.quotationCanEdit),
        quotationCanExport: Boolean(tech.quotationCanExport),
        mfaEnrollmentRequired: mfaService.mustEnroll(tech),
      },
      clockLog: openLog
        ? { id: openLog.id, clockIn: openLog.clockIn, date: openLog.date }
        : undefined,
      clockedIn,
      mfaEnrollmentRequired: mfaService.mustEnroll(tech),
    };
  }

  // ── Super Admin login ───────────────────────────────────────────────────────

  async loginAsSuperAdmin(
    dto: LoginDtoType,
    ip?: string,
  ): Promise<AdminLoginResponse> {
    const user = await authRepository.findUserByIdentity(dto.email);

    if (!user || user.role !== "SUPER_ADMIN")
      throw new AppError("Invalid credentials", 401);
    if (!user.isActive) throw new AppError("Account is deactivated", 403);

    const valid = await BcryptService.comparePassword(
      dto.password,
      user.passwordHash,
    );
    if (!valid) throw new AppError("Invalid credentials", 401);

    if (mfaService.needsChallenge(user)) {
      return mfaService.buildChallenge(
        user.id,
        "USER",
        "login",
        user.tokenVersion,
      );
    }

    return this.completeAdminLoginAfterMfa(user, ip);
  }

  async completeAdminLoginAfterMfa(
    user: IAuthUserWithPassword,
    ip?: string,
  ): Promise<LoginResult> {
    const tokenVersion = user.tokenVersion;
    const token = await this.issueSessionToken({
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

    const {
      passwordHash: _,
      totpSecretEncrypted: _s,
      mfaPendingSecretEncrypted: _p,
      mfaBackupCodesJson: _b,
      mfaEnabled: _m,
      mfaEnabledAt: _ma,
      ...safeUser
    } = user;
    const modulePermissions = permissionsToArray(
      await getUserModulePermissions(user.id),
    );
    return {
      token,
      user: {
        ...safeUser,
        tokenVersion,
        modulePermissions,
        mfaEnrollmentRequired: mfaService.mustEnroll(user),
      } as IAdminAuthUser,
      greeting: buildGreeting(user.name),
      mfaEnrollmentRequired: mfaService.mustEnroll(user),
    };
  }

  async getAdminPermissions(actor: JWTPayload) {
    if (actor.role !== "SUPER_ADMIN") {
      throw new AppError("Forbidden", 403);
    }
    const user = await authRepository.findUserById(actor.id);
    if (!user || !user.isActive) {
      throw new AppError("User not found", 404);
    }
    const resolved = await resolveUserPermissions(actor.id);
    return {
      departmentId: user.departmentId ?? null,
      orgRoleId: resolved.orgRoleId,
      orgRoleCode: resolved.orgRoleCode,
      orgRoleName: resolved.orgRoleName,
      selfScoped: resolved.selfScoped,
      modulePermissions: permissionsToArray(resolved.grants),
    };
  }

  /** Current actor's effective module permissions (admin or technician). */
  async getMyPermissions(actor: JWTPayload) {
    if (actor.role !== "SUPER_ADMIN" && actor.role !== "TECHNICIAN") {
      throw new AppError("Forbidden", 403);
    }
    const resolved = await loadResolvedForActor(actor);
    return {
      orgRoleId: resolved.orgRoleId,
      orgRoleCode: resolved.orgRoleCode,
      orgRoleName: resolved.orgRoleName,
      audience: resolved.audience,
      selfScoped: resolved.selfScoped,
      overridesApplied: resolved.overridesApplied,
      modulePermissions: permissionsToArray(resolved.grants),
      ...(actor.role === "TECHNICIAN"
        ? quotationFlagsFromGrants(resolved.grants)
        : {}),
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
  ): Promise<TechnicianLoginResponse> {
    const tech = await authRepository.findTechnicianByEmail(dto.email);
    if (!tech) throw new AppError("Invalid credentials", 401);
    if (!tech.isActive)
      throw new AppError("Technician account is inactive", 403);

    const valid = await BcryptService.comparePassword(
      dto.password,
      tech.passwordHash,
    );
    if (!valid) throw new AppError("Invalid credentials", 401);

    if (mfaService.needsChallenge(tech)) {
      return mfaService.buildChallenge(
        tech.id,
        "TECHNICIAN",
        "login",
        tech.tokenVersion,
      );
    }

    return this.completeTechnicianLoginAfterMfa(tech, ip);
  }

  async completeTechnicianLoginAfterMfa(
    tech: ITechnicianAuthUserWithPassword,
    ip?: string,
  ): Promise<TechnicianLoginResult> {
    const openLog = await authRepository.findOpenClockLog(tech.id);
    const clockedIn = !!openLog;

    const tokenVersion = tech.tokenVersion;
    const token = await this.issueSessionToken({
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
      actorName: tech.fullName,
      actorType: ActorType.TECHNICIAN,
      performedByTechId: tech.id,
      detail: {
        portal: "TECHNICIAN_APP",
        note: clockedIn ? "login_while_clocked_in" : "login_not_clocked_in",
        tokenVersion,
      },
      ipAddress: ip,
    }).catch(console.error);

    const resolved = await resolveTechnicianPermissions(tech.id);
    const quoteFlags = quotationFlagsFromGrants(resolved.grants);

    return {
      token,
      user: {
        id: tech.id,
        techId: tech.techId,
        name: tech.fullName,
        email: tech.email,
        phone: tech.phone,
        role: tech.role,
        orgRoleId: resolved.orgRoleId,
        selfScoped: true,
        modulePermissions: permissionsToArray(resolved.grants),
        quotationCanCreate: quoteFlags.quotationCanCreate,
        quotationCanEdit: quoteFlags.quotationCanEdit,
        quotationCanExport: quoteFlags.quotationCanExport,
        mfaEnrollmentRequired: mfaService.mustEnroll(tech),
      },
      clockedIn,
      mfaEnrollmentRequired: mfaService.mustEnroll(tech),
    };
  }

  async verifyMfaChallenge(
    dto: MfaVerifyDtoType,
    ip?: string,
  ): Promise<AdminLoginResponse | TechnicianLoginResponse> {
    let challenge;
    try {
      challenge = JWTService.verifyMfaChallengeToken(dto.mfaToken);
    } catch (err) {
      if (err instanceof TokenExpiredAuthError) {
        throw new AppError("MFA challenge expired — log in again", 401);
      }
      if (err instanceof TokenInvalidAuthError) {
        throw new AppError("Invalid MFA challenge", 401);
      }
      throw err;
    }

    if (challenge.actorType === "USER") {
      const user = await authRepository.findUserById(challenge.sub);
      if (!user || !user.isActive || user.role !== "SUPER_ADMIN") {
        throw new AppError("Invalid credentials", 401);
      }
      if (user.tokenVersion !== challenge.tokenVersion) {
        throw new AppError("MFA challenge expired — log in again", 401);
      }
      if (!mfaService.needsChallenge(user)) {
        throw new AppError("MFA is not enabled for this account", 400);
      }

      await mfaService.verifyTotpOrBackup(
        user.totpSecretEncrypted!,
        user.mfaBackupCodesJson,
        dto.code,
        async (remaining) => {
          await authRepository.updateUserBackupCodes(
            user.id,
            remaining ? serializeBackupHashes(remaining) : null,
          );
        },
      );

      return this.completeAdminLoginAfterMfa(user, ip);
    }

    const tech = await authRepository.findTechnicianById(challenge.sub);
    if (!tech || !tech.isActive) {
      throw new AppError("Invalid credentials", 401);
    }
    if (tech.tokenVersion !== challenge.tokenVersion) {
      throw new AppError("MFA challenge expired — log in again", 401);
    }
    if (!mfaService.needsChallenge(tech)) {
      throw new AppError("MFA is not enabled for this account", 400);
    }

    await mfaService.verifyTotpOrBackup(
      tech.totpSecretEncrypted!,
      tech.mfaBackupCodesJson,
      dto.code,
      async (remaining) => {
        await authRepository.updateTechnicianBackupCodes(
          tech.id,
          remaining ? serializeBackupHashes(remaining) : null,
        );
      },
    );

    if (challenge.intent === "clock_in") {
      if (!dto.location) {
        throw new AppError(
          "Location is required to clock in. Enable GPS and try again.",
          400,
        );
      }
      return this.completeTechnicianClockInAfterMfa(tech, ip, dto.location);
    }
    return this.completeTechnicianLoginAfterMfa(tech, ip);
  }

  // ── Technician clock-out ────────────────────────────────────────────────────

  async clockOutTechnician(
    technicianId: string,
    actor: JWTPayload,
    dto: ClockOutDtoType,
    ip?: string,
  ): Promise<ClockOutResult> {
    const openLog = await authRepository.findOpenClockLog(technicianId);
    if (!openLog)
      throw new AppError("No active clock-in session found", 400);

    const { clockIn, clockOut } = await authRepository.setClockOut(
      openLog.id,
      dto.location,
    );
    const hoursWorked = hoursBetween(clockIn, clockOut);

    void AuditService.log({
      action: AuditAction.CLOCK_OUT,
      entityType: "Technician",
      entityId: technicianId,
      actorName: actor.name,
      actorType: ActorType.TECHNICIAN,
      performedByTechId: technicianId,
      detail: {
        clockIn,
        clockOut,
        hoursWorked,
        latitude: dto.location.latitude,
        longitude: dto.location.longitude,
        accuracy: dto.location.accuracy ?? null,
      },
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

    // Only mail known active accounts — never relay to attacker-supplied addresses.
    if (isAccountActive && actor) {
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
      const expiresIn = passwordResetExpiryCopy();

      void transporter
        .sendMail({
          from: `"Racca CRM" <${process.env.SMTP_USER}>`,
          to: actor.email,
          subject: "Password Reset Request — Racca CRM",
          html: `<p>Hello <strong>${name}</strong>,</p>
<p>You requested a password reset. Click the link below to proceed:</p>
<p><a href="${link}">${link}</a></p>
<p>This link expires in ${expiresIn}. If you did not request this, please ignore this email.</p>
<p>Best regards,<br/>Racca CRM Support Team</p>`,
          text:
            `Hello ${name},\n\n` +
            `You can reset your password using the following link:\n${link}\n\n` +
            `This link expires in ${expiresIn}. If you did not request this, please ignore this email.\n\n` +
            `Best regards,\nRacca CRM Support Team`,
        })
        .catch((err) =>
          console.error(
            `[MAIL] Failed to send password reset email to ${actor.email}:`,
            err.message,
          ),
        );
    }

    return { message: SAFE_MSG };
  }

  /** Revoke only the session attached to the authenticated bearer token. */
  async logout(actor: JWTPayload): Promise<{ message: string }> {
    if (!actor.sid) throw new AppError("Session could not be identified", 409);
    await authRepository.revokeSession(actor.sid, actor);
    return { message: "This device has been logged out" };
  }

  /** Revoke all sessions and rotate tokenVersion to invalidate legacy tokens. */
  async logoutAll(actor: JWTPayload): Promise<{ message: string }> {
    await authRepository.revokeAllSessions(actor);
    return { message: "All devices have been logged out" };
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
