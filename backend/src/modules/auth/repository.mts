import { prisma } from "@/lib/prisma.mts";
import type {
  IAuthUserWithPassword,
  ITechnicianAuthUserWithPassword,
  TechnicianClockLogResult,
} from "./interface.mts";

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
};

class AuthRepository {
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

  // ── Clock logs ──────────────────────────────────────────────────────────────

  async upsertTodayClockLog(
    technicianId: string,
  ): Promise<TechnicianClockLogResult> {
    const today = new Date(new Date().toISOString().slice(0, 10));
    return prisma.clockLog.upsert({
      where: { technicianId_date: { technicianId, date: today } },
      update: {},
      create: { technicianId, date: today, clockIn: new Date(), isOpen: true },
      select: { id: true, clockIn: true, date: true },
    });
  }

  async findOpenClockLogForToday(
    technicianId: string,
  ): Promise<{ id: string; clockIn: Date; date: Date } | null> {
    const today = new Date(new Date().toISOString().slice(0, 10));
    return prisma.clockLog.findFirst({
      where: { technicianId, date: today, clockOut: null },
      select: { id: true, clockIn: true, date: true },
    });
  }

  async setClockOut(
    clockLogId: string,
  ): Promise<{ clockIn: Date; clockOut: Date }> {
    return prisma.clockLog.update({
      where: { id: clockLogId },
      data: { clockOut: new Date(), isOpen: false },
      select: { clockIn: true, clockOut: true },
    }) as Promise<{ clockIn: Date; clockOut: Date }>;
  }
}

export default new AuthRepository();
