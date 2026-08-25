// src/modules/auth/mfa.service.mts
import JWTService from "@/lib/jwt.mts";
import { encryptSecret, decryptSecret } from "@/lib/mfa-crypto.mts";
import {
  buildOtpAuthUrl,
  buildQrDataUrl,
  consumeBackupCode,
  generateBackupCodes,
  generateTotpSecret,
  serializeBackupHashes,
  verifyTotpCode,
} from "@/lib/totp.mts";
import BcryptService from "@/lib/brcypt.mts";
import { AppError } from "@/middlewares/error.middleware.mts";
import AuditService from "@/utils/audit.service.mts";
import { ActorType, AuditAction } from "@prisma/client.ts";
import type { JWTPayload } from "@/lib/jwt.mts";
import authRepository from "./repository.mts";
import type {
  MfaConfirmSetupDtoType,
  MfaDisableDtoType,
  MfaRegenerateBackupDtoType,
  MfaAdminResetDtoType,
} from "./dto.mts";
import type { MfaRequiredResult } from "./interface.mts";

function isMfaActive(row: {
  mfaEnabled?: boolean;
  totpSecretEncrypted?: string | null;
}): boolean {
  return Boolean(row.mfaEnabled && row.totpSecretEncrypted);
}

/** MFA_REQUIRED=true|false, or default on for staging/production APP_ENV / NODE_ENV. */
export function isMfaRequiredGlobally(): boolean {
  const flag = process.env.MFA_REQUIRED?.trim().toLowerCase();
  if (flag === "false" || flag === "0") return false;
  if (flag === "true" || flag === "1") return true;
  const env = process.env.NODE_ENV ?? "development";
  const appEnv = process.env.APP_ENV?.trim().toLowerCase() ?? "";
  return (
    env === "production" ||
    env === "staging" ||
    appEnv === "production" ||
    appEnv === "staging"
  );
}

class MfaService {
  isEnrolled(row: {
    mfaEnabled?: boolean;
    totpSecretEncrypted?: string | null;
  }): boolean {
    return isMfaActive(row);
  }

  /** Actor must enroll before using the rest of the app (prod-like by default). */
  mustEnroll(row: {
    mfaEnabled?: boolean;
    totpSecretEncrypted?: string | null;
  }): boolean {
    return isMfaRequiredGlobally() && !isMfaActive(row);
  }

  buildChallenge(
    actorId: string,
    actorType: "USER" | "TECHNICIAN",
    intent: "login" | "clock_in",
    tokenVersion: number,
  ): MfaRequiredResult {
    return {
      mfaRequired: true,
      mfaToken: JWTService.signMfaChallengeToken({
        userId: actorId,
        actorType,
        intent,
        tokenVersion,
      }),
      actorType,
      intent,
    };
  }

  needsChallenge(row: {
    mfaEnabled?: boolean;
    totpSecretEncrypted?: string | null;
  }): boolean {
    return isMfaActive(row);
  }

  async verifyTotpOrBackup(
    encryptedSecret: string,
    backupJson: string | null | undefined,
    code: string,
    onBackupUsed: (remaining: string[] | null) => Promise<void>,
  ): Promise<void> {
    const secret = decryptSecret(encryptedSecret);
    if (await verifyTotpCode(secret, code)) return;

    const remaining = await consumeBackupCode(code, backupJson);
    if (remaining) {
      await onBackupUsed(remaining.length ? remaining : null);
      return;
    }
    throw new AppError("Invalid authenticator or backup code", 400);
  }

  async getStatus(actor: JWTPayload) {
    if (actor.role === "SUPER_ADMIN") {
      const user = await authRepository.findUserById(actor.id);
      if (!user) throw new AppError("User not found", 404);
      return {
        mfaEnabled: Boolean(user.mfaEnabled),
        mfaEnabledAt: user.mfaEnabledAt ?? null,
        backupCodesRemaining: this.countBackupCodes(user.mfaBackupCodesJson),
      };
    }
    if (actor.role === "TECHNICIAN") {
      const tech = await authRepository.findTechnicianById(actor.id);
      if (!tech) throw new AppError("Technician not found", 404);
      return {
        mfaEnabled: Boolean(tech.mfaEnabled),
        mfaEnabledAt: tech.mfaEnabledAt ?? null,
        backupCodesRemaining: this.countBackupCodes(tech.mfaBackupCodesJson),
      };
    }
    throw new AppError("Forbidden", 403);
  }

  private countBackupCodes(json: string | null | undefined): number {
    if (!json) return 0;
    try {
      const arr = JSON.parse(json);
      return Array.isArray(arr) ? arr.length : 0;
    } catch {
      return 0;
    }
  }

  async startSetup(actor: JWTPayload) {
    const secret = generateTotpSecret();
    const encrypted = encryptSecret(secret);
    let accountName: string;

    if (actor.role === "SUPER_ADMIN") {
      const user = await authRepository.findUserById(actor.id);
      if (!user) throw new AppError("User not found", 404);
      if (isMfaActive(user)) {
        throw new AppError("MFA is already enabled", 400);
      }
      accountName = user.email;
      await authRepository.setUserMfaPendingSecret(user.id, encrypted);
    } else if (actor.role === "TECHNICIAN") {
      const tech = await authRepository.findTechnicianById(actor.id);
      if (!tech) throw new AppError("Technician not found", 404);
      if (isMfaActive(tech)) {
        throw new AppError("MFA is already enabled", 400);
      }
      accountName = tech.email;
      await authRepository.setTechnicianMfaPendingSecret(tech.id, encrypted);
    } else {
      throw new AppError("Forbidden", 403);
    }

    const otpauthUrl = buildOtpAuthUrl(accountName, secret);
    const qrDataUrl = await buildQrDataUrl(otpauthUrl);

    return {
      secret,
      otpauthUrl,
      qrDataUrl,
      issuer: process.env.MFA_ISSUER?.trim() || "Racca SupportMi",
    };
  }

  async confirmSetup(dto: MfaConfirmSetupDtoType, actor: JWTPayload) {
    let pending: string | null | undefined;
    let accountId: string;

    if (actor.role === "SUPER_ADMIN") {
      const user = await authRepository.findUserById(actor.id);
      if (!user) throw new AppError("User not found", 404);
      if (isMfaActive(user)) throw new AppError("MFA is already enabled", 400);
      pending = user.mfaPendingSecretEncrypted;
      accountId = user.id;
    } else if (actor.role === "TECHNICIAN") {
      const tech = await authRepository.findTechnicianById(actor.id);
      if (!tech) throw new AppError("Technician not found", 404);
      if (isMfaActive(tech)) throw new AppError("MFA is already enabled", 400);
      pending = tech.mfaPendingSecretEncrypted;
      accountId = tech.id;
    } else {
      throw new AppError("Forbidden", 403);
    }

    if (!pending) {
      throw new AppError("Start MFA setup before confirming", 400);
    }

    let secret: string;
    try {
      secret = decryptSecret(pending);
    } catch {
      throw new AppError("Invalid pending MFA secret — restart setup", 400);
    }

    if (!(await verifyTotpCode(secret, dto.code))) {
      throw new AppError("Invalid authenticator code", 400);
    }

    const { codes, hashes } = await generateBackupCodes();
    const backupJson = serializeBackupHashes(hashes);

    if (actor.role === "SUPER_ADMIN") {
      await authRepository.enableUserMfa(accountId, pending, backupJson);
    } else {
      await authRepository.enableTechnicianMfa(accountId, pending, backupJson);
    }

    void AuditService.log({
      action: AuditAction.LOGIN,
      entityType: actor.role === "SUPER_ADMIN" ? "User" : "Technician",
      entityId: accountId,
      actorName: actor.name,
      actorType:
        actor.role === "SUPER_ADMIN" ? ActorType.USER : ActorType.TECHNICIAN,
      performedByUserId: actor.role === "SUPER_ADMIN" ? actor.id : undefined,
      performedByTechId: actor.role === "TECHNICIAN" ? actor.id : undefined,
      detail: { action: "mfa_enabled" },
    }).catch(console.error);

    return {
      mfaEnabled: true,
      backupCodes: codes,
      message:
        "MFA enabled. Store these backup codes safely — they are shown only once.",
    };
  }

  async disable(dto: MfaDisableDtoType, actor: JWTPayload) {
    if (isMfaRequiredGlobally()) {
      throw new AppError(
        "MFA cannot be disabled while organization MFA enforcement is on",
        403,
      );
    }
    if (actor.role === "SUPER_ADMIN") {
      const user = await authRepository.findUserById(actor.id);
      if (!user) throw new AppError("User not found", 404);
      if (!isMfaActive(user)) throw new AppError("MFA is not enabled", 400);

      const pwOk = await BcryptService.comparePassword(
        dto.currentPassword,
        user.passwordHash,
      );
      if (!pwOk) throw new AppError("Invalid password", 401);

      await this.verifyTotpOrBackup(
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

      await authRepository.disableUserMfa(user.id);
    } else if (actor.role === "TECHNICIAN") {
      const tech = await authRepository.findTechnicianById(actor.id);
      if (!tech) throw new AppError("Technician not found", 404);
      if (!isMfaActive(tech)) throw new AppError("MFA is not enabled", 400);

      const pwOk = await BcryptService.comparePassword(
        dto.currentPassword,
        tech.passwordHash,
      );
      if (!pwOk) throw new AppError("Invalid password", 401);

      await this.verifyTotpOrBackup(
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

      await authRepository.disableTechnicianMfa(tech.id);
    } else {
      throw new AppError("Forbidden", 403);
    }

    void AuditService.log({
      action: AuditAction.LOGIN,
      entityType: actor.role === "SUPER_ADMIN" ? "User" : "Technician",
      entityId: actor.id,
      actorName: actor.name,
      actorType:
        actor.role === "SUPER_ADMIN" ? ActorType.USER : ActorType.TECHNICIAN,
      performedByUserId: actor.role === "SUPER_ADMIN" ? actor.id : undefined,
      performedByTechId: actor.role === "TECHNICIAN" ? actor.id : undefined,
      detail: { action: "mfa_disabled" },
    }).catch(console.error);

    return { mfaEnabled: false, message: "MFA disabled" };
  }

  async regenerateBackupCodes(
    dto: MfaRegenerateBackupDtoType,
    actor: JWTPayload,
  ) {
    if (actor.role === "SUPER_ADMIN") {
      const user = await authRepository.findUserById(actor.id);
      if (!user) throw new AppError("User not found", 404);
      if (!isMfaActive(user)) throw new AppError("MFA is not enabled", 400);

      const pwOk = await BcryptService.comparePassword(
        dto.currentPassword,
        user.passwordHash,
      );
      if (!pwOk) throw new AppError("Invalid password", 401);

      const secret = decryptSecret(user.totpSecretEncrypted!);
      if (!(await verifyTotpCode(secret, dto.code))) {
        throw new AppError("Invalid authenticator code", 400);
      }

      const { codes, hashes } = await generateBackupCodes();
      await authRepository.updateUserBackupCodes(
        user.id,
        serializeBackupHashes(hashes),
      );
      return { backupCodes: codes };
    }

    if (actor.role === "TECHNICIAN") {
      const tech = await authRepository.findTechnicianById(actor.id);
      if (!tech) throw new AppError("Technician not found", 404);
      if (!isMfaActive(tech)) throw new AppError("MFA is not enabled", 400);

      const pwOk = await BcryptService.comparePassword(
        dto.currentPassword,
        tech.passwordHash,
      );
      if (!pwOk) throw new AppError("Invalid password", 401);

      const secret = decryptSecret(tech.totpSecretEncrypted!);
      if (!(await verifyTotpCode(secret, dto.code))) {
        throw new AppError("Invalid authenticator code", 400);
      }

      const { codes, hashes } = await generateBackupCodes();
      await authRepository.updateTechnicianBackupCodes(
        tech.id,
        serializeBackupHashes(hashes),
      );
      return { backupCodes: codes };
    }

    throw new AppError("Forbidden", 403);
  }

  /** System admin recovery when authenticator + backup codes are lost. */
  async adminReset(dto: MfaAdminResetDtoType, actor: JWTPayload) {
    if (!actor.isSystemAdmin) {
      throw new AppError("Only system administrators can reset MFA", 403);
    }

    if (dto.actorType === "USER") {
      const user = await authRepository.findUserById(dto.actorId);
      if (!user) throw new AppError("User not found", 404);
      await authRepository.disableUserMfa(user.id);
    } else {
      const tech = await authRepository.findTechnicianById(dto.actorId);
      if (!tech) throw new AppError("Technician not found", 404);
      await authRepository.disableTechnicianMfa(tech.id);
    }

    void AuditService.log({
      action: AuditAction.LOGIN,
      entityType: dto.actorType === "USER" ? "User" : "Technician",
      entityId: dto.actorId,
      actorName: actor.name,
      actorType: ActorType.USER,
      performedByUserId: actor.id,
      detail: { action: "mfa_admin_reset", targetType: dto.actorType },
    }).catch(console.error);

    return {
      mfaEnabled: false,
      message: "MFA reset. The account can enroll again after login.",
    };
  }
}

export default new MfaService();
