import { prisma } from "@/lib/prisma.mts";
import type {
  IAuthUserWithPassword,
  ITechnicianAuthUserWithPassword,
  TechnicianClockLogResult,
} from "./interface.mts";
import {
  getTechnicianPrimaryBranchId,
} from "@/lib/branch-scope.mts";
import { AppError } from "@/middlewares/error.middleware.mts";
import { istTodayUtcMidnight } from "@/utils/istDate.mts";
import type { Role } from "@prisma/client.ts";

type AuthActor = { id: string; role: Role };

const authUserSelect = {
  id: true,
  name: true,
  email: true,
  phone: true,
  role: true,
  superAdminLevel: true,
  dob: true,
  isActive: true,
  isSystemAdmin: true,
  designation: true,
  quotationCanCreate: true,
  quotationCanEdit: true,
  quotationCanApprove: true,
  quotationCanExport: true,
  quotationCanDelete: true,
  quotationViewOnly: true,
  tokenVersion: true,
  passwordHash: true,
  departmentId: true,
  orgRoleId: true,
  mfaEnabled: true,
  totpSecretEncrypted: true,
  mfaPendingSecretEncrypted: true,
  mfaBackupCodesJson: true,
  mfaEnabledAt: true,
  createdAt: true,
  updatedAt: true,
};

const technicianAuthSelect = {
  id: true,
  techId: true,
  fullName: true,
  role: true,
  email: true,
  phone: true,
  city: true,
  address: true,
  panNumber: true,
  isActive: true,
  joinDate: true,
  createdAt: true,
  updatedAt: true,
  tokenVersion: true,
  passwordHash: true,
  dob: true,
  quotationCanCreate: true,
  quotationCanEdit: true,
  quotationCanExport: true,
  mfaEnabled: true,
  totpSecretEncrypted: true,
  mfaPendingSecretEncrypted: true,
  mfaBackupCodesJson: true,
  mfaEnabledAt: true,
};

class AuthRepository {
  async createSession(
    sessionId: string,
    actor: AuthActor,
    expiresAt: Date,
  ): Promise<void> {
    const actorWhere =
      actor.role === "SUPER_ADMIN"
        ? { userId: actor.id }
        : { technicianId: actor.id };

    // Prune only this account's expired sessions; active/recent records remain
    // available for individual revocation until their tokens expire.
    await prisma.authSession.deleteMany({
      where: { ...actorWhere, expiresAt: { lte: new Date() } },
    });
    await prisma.authSession.create({
      data: {
        id: sessionId,
        expiresAt,
        ...(actor.role === "SUPER_ADMIN"
          ? { user: { connect: { id: actor.id } } }
          : { technician: { connect: { id: actor.id } } }),
      },
    });
  }

  async revokeSession(sessionId: string, actor: AuthActor): Promise<void> {
    const actorWhere =
      actor.role === "SUPER_ADMIN"
        ? { userId: actor.id }
        : { technicianId: actor.id };
    await prisma.authSession.updateMany({
      where: { id: sessionId, ...actorWhere, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  async revokeAllSessions(actor: AuthActor): Promise<void> {
    const actorWhere =
      actor.role === "SUPER_ADMIN"
        ? { userId: actor.id }
        : { technicianId: actor.id };
    await prisma.$transaction(async (tx) => {
      await tx.authSession.updateMany({
        where: { ...actorWhere, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      if (actor.role === "SUPER_ADMIN") {
        await tx.user.update({
          where: { id: actor.id },
          data: { tokenVersion: { increment: 1 } },
        });
      } else {
        await tx.technician.update({
          where: { id: actor.id },
          data: { tokenVersion: { increment: 1 } },
        });
      }
    });
  }

  // ── User ────────────────────────────────────────────────────────────────────

  async findUserByIdentity(
    identity: string,
  ): Promise<IAuthUserWithPassword | null> {
    const isEmail = identity.includes("@");
    return prisma.user.findFirst({
      where: isEmail ? { email: identity } : { phone: identity },
      select: authUserSelect,
    }) as Promise<IAuthUserWithPassword | null>;
  }

  async findUserById(id: string): Promise<IAuthUserWithPassword | null> {
    return prisma.user.findUnique({
      where: { id },
      select: authUserSelect,
    }) as Promise<IAuthUserWithPassword | null>;
  }

  async incrementUserTokenVersion(userId: string): Promise<number> {
    const { tokenVersion } = await prisma.user.update({
      where: { id: userId },
      data: { tokenVersion: { increment: 1 } },
      select: { tokenVersion: true },
    });
    return tokenVersion;
  }

  async updateUserPasswordAndRotateToken(
    userId: string,
    passwordHash: string,
  ): Promise<void> {
    await prisma.user.update({
      where: { id: userId },
      data: { passwordHash, tokenVersion: { increment: 1 } },
    });
  }

  // ── Technician ──────────────────────────────────────────────────────────────

  // Used for login + clock-in — only active technicians can log in
  async findTechnicianByEmail(
    email: string,
  ): Promise<ITechnicianAuthUserWithPassword | null> {
    return prisma.technician.findFirst({
      where: { email, isActive: true },
      select: technicianAuthSelect,
    }) as Promise<ITechnicianAuthUserWithPassword | null>;
  }

  // Used for forgot-password — must check inactive too so we don't leak info
  // (we return the same safe message regardless, so no enumeration risk)
  async findTechnicianByEmailForReset(
    email: string,
  ): Promise<ITechnicianAuthUserWithPassword | null> {
    return prisma.technician.findFirst({
      where: { email },
      select: technicianAuthSelect,
    }) as Promise<ITechnicianAuthUserWithPassword | null>;
  }

  // Used for reset-password + change-password — look up by ID from JWT/token
  async findTechnicianById(
    id: string,
  ): Promise<ITechnicianAuthUserWithPassword | null> {
    return prisma.technician.findUnique({
      where: { id },
      select: technicianAuthSelect,
    }) as Promise<ITechnicianAuthUserWithPassword | null>;
  }

  async incrementTechnicianTokenVersion(id: string): Promise<number> {
    const { tokenVersion } = await prisma.technician.update({
      where: { id },
      data: { tokenVersion: { increment: 1 } },
      select: { tokenVersion: true },
    });
    return tokenVersion;
  }

  async updateTechnicianPasswordAndRotateToken(
    id: string,
    passwordHash: string,
  ): Promise<void> {
    await prisma.technician.update({
      where: { id },
      data: { passwordHash, tokenVersion: { increment: 1 } },
    });
  }

  async setUserMfaPendingSecret(
    userId: string,
    encryptedSecret: string,
  ): Promise<void> {
    await prisma.user.update({
      where: { id: userId },
      data: { mfaPendingSecretEncrypted: encryptedSecret },
    });
  }

  async enableUserMfa(
    userId: string,
    encryptedSecret: string,
    backupCodesJson: string,
  ): Promise<void> {
    await prisma.user.update({
      where: { id: userId },
      data: {
        mfaEnabled: true,
        totpSecretEncrypted: encryptedSecret,
        mfaPendingSecretEncrypted: null,
        mfaBackupCodesJson: backupCodesJson,
        mfaEnabledAt: new Date(),
        tokenVersion: { increment: 1 },
      },
    });
  }

  async disableUserMfa(userId: string): Promise<void> {
    await prisma.user.update({
      where: { id: userId },
      data: {
        mfaEnabled: false,
        totpSecretEncrypted: null,
        mfaPendingSecretEncrypted: null,
        mfaBackupCodesJson: null,
        mfaEnabledAt: null,
        tokenVersion: { increment: 1 },
      },
    });
  }

  async updateUserBackupCodes(
    userId: string,
    backupCodesJson: string | null,
  ): Promise<void> {
    await prisma.user.update({
      where: { id: userId },
      data: { mfaBackupCodesJson: backupCodesJson },
    });
  }

  async setTechnicianMfaPendingSecret(
    techId: string,
    encryptedSecret: string,
  ): Promise<void> {
    await prisma.technician.update({
      where: { id: techId },
      data: { mfaPendingSecretEncrypted: encryptedSecret },
    });
  }

  async enableTechnicianMfa(
    techId: string,
    encryptedSecret: string,
    backupCodesJson: string,
  ): Promise<void> {
    await prisma.technician.update({
      where: { id: techId },
      data: {
        mfaEnabled: true,
        totpSecretEncrypted: encryptedSecret,
        mfaPendingSecretEncrypted: null,
        mfaBackupCodesJson: backupCodesJson,
        mfaEnabledAt: new Date(),
        tokenVersion: { increment: 1 },
      },
    });
  }

  async disableTechnicianMfa(techId: string): Promise<void> {
    await prisma.technician.update({
      where: { id: techId },
      data: {
        mfaEnabled: false,
        totpSecretEncrypted: null,
        mfaPendingSecretEncrypted: null,
        mfaBackupCodesJson: null,
        mfaEnabledAt: null,
        tokenVersion: { increment: 1 },
      },
    });
  }

  async updateTechnicianBackupCodes(
    techId: string,
    backupCodesJson: string | null,
  ): Promise<void> {
    await prisma.technician.update({
      where: { id: techId },
      data: { mfaBackupCodesJson: backupCodesJson },
    });
  }

  // ── Clock logs ──────────────────────────────────────────────────────────────

  async upsertTodayClockLog(
    technicianId: string,
    location: {
      latitude: number;
      longitude: number;
      accuracy?: number | null;
    },
  ): Promise<TechnicianClockLogResult> {
    const today = istTodayUtcMidnight();
    const branchId = await getTechnicianPrimaryBranchId(technicianId);
    if (!branchId) {
      throw new AppError(
        "No branch assigned. Contact an admin to assign your branch before clocking in.",
        400,
      );
    }

    // Block a second open session (e.g. after IST midnight while yesterday is still open).
    const openAny = await this.findOpenClockLog(technicianId);
    if (openAny) {
      return { ...openAny, created: false };
    }

    const existingToday = await prisma.clockLog.findFirst({
      where: { technicianId, date: today },
      select: { id: true, clockIn: true, date: true, clockOut: true },
      orderBy: { sequence: "asc" },
    });

    if (existingToday) {
      // Already have a row for today (usually already clocked out) — do not overwrite.
      return {
        id: existingToday.id,
        clockIn: existingToday.clockIn,
        date: existingToday.date,
        created: false,
      };
    }

    const created = await prisma.clockLog.create({
      data: {
        technicianId,
        date: today,
        clockIn: new Date(),
        isOpen: true,
        branchId,
        kind: "MORNING",
        sequence: 1,
        clockInLat: location.latitude,
        clockInLng: location.longitude,
        clockInAccuracy: location.accuracy ?? null,
      },
      select: { id: true, clockIn: true, date: true },
    });

    return { ...created, created: true };
  }

  /** Any still-open clock session for this technician (not limited to IST today). */
  async findOpenClockLog(
    technicianId: string,
  ): Promise<{ id: string; clockIn: Date; date: Date } | null> {
    return prisma.clockLog.findFirst({
      where: { technicianId, clockOut: null, isOpen: true },
      orderBy: { date: "desc" },
      select: { id: true, clockIn: true, date: true },
    });
  }

  async setClockOut(
    clockLogId: string,
    location: {
      latitude: number;
      longitude: number;
      accuracy?: number | null;
    },
  ): Promise<{ clockIn: Date; clockOut: Date }> {
    return prisma.clockLog.update({
      where: { id: clockLogId },
      data: {
        clockOut: new Date(),
        isOpen: false,
        clockOutLat: location.latitude,
        clockOutLng: location.longitude,
        clockOutAccuracy: location.accuracy ?? null,
      },
      select: { clockIn: true, clockOut: true },
    }) as Promise<{ clockIn: Date; clockOut: Date }>;
  }
}

export default new AuthRepository();
