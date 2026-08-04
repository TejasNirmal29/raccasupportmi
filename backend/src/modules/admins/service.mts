import BcryptService from "@/lib/brcypt.mts";
import { AppError } from "@/middlewares/error.middleware.mts";
import AuditService from "@/utils/audit.service.mts";
import adminRepository from "./repository.mts";
import { Role, AuditAction, ActorType, Prisma } from "@prisma/client.ts";
import type {
  CreateAdminDtoType,
  UpdateAdminDtoType,
  AdminListQueryDtoType,
} from "./dto.mts";
import type { JWTPayload } from "@/lib/jwt.mts";

const parseDobToDate = (dob: string): Date => {
  // For YYYY-MM-DD, construct UTC midnight explicitly to prevent timezone drift.
  if (/^\d{4}-\d{2}-\d{2}$/.test(dob)) {
    const [y, m, d] = dob.split("-").map(Number);
    return new Date(Date.UTC(y, m - 1, d));
  }
  return new Date(dob);
};

class AdminService {
  async createAdmin(dto: CreateAdminDtoType, actor: JWTPayload, ip?: string) {
    const exists = await adminRepository.findByEmailOrPhone(
      dto.email,
      dto.phone,
    );
    if (exists) throw new AppError("Email or phone already in use", 409);

    const passwordHash = await BcryptService.hashPassword(dto.password);

    const admin = await adminRepository.create({
      name: dto.name,
      email: dto.email,
      phone: dto.phone,
      passwordHash,
      role: Role.SUPER_ADMIN,
      superAdminLevel: dto.superAdminLevel,
      isSystemAdmin: dto.isSystemAdmin,
      quotationCanCreate: dto.quotationCanCreate,
      quotationCanEdit: dto.quotationCanEdit,
      quotationCanApprove: dto.quotationCanApprove,
      quotationCanExport: dto.quotationCanExport,
      quotationCanDelete: dto.quotationCanDelete,
      quotationViewOnly: dto.quotationViewOnly,
      isActive: true,
    });

    void AuditService.log({
      action: AuditAction.ADMIN_CREATED,
      entityType: "User",
      entityId: admin.id,
      performedByUserId: actor.id,
      actorName: actor.name,
      actorType: ActorType.USER,
      detail: { email: admin.email, superAdminLevel: admin.superAdminLevel },
      ipAddress: ip,
    }).catch(console.error);

    return admin;
  }

  async getAllAdmins(query: AdminListQueryDtoType) {
    return adminRepository.findAll(query);
  }

  async getAdminById(id: string) {
    const admin = await adminRepository.findById(id);
    if (!admin) throw new AppError("Admin not found", 404);
    return admin;
  }

  async updateAdmin(
    id: string,
    dto: UpdateAdminDtoType,
    actor: JWTPayload,
    ip?: string,
  ) {
    const admin = await this.getAdminById(id);

    if (admin.isSystemAdmin && !actor.isSystemAdmin) {
      throw new AppError("Cannot modify a system admin account", 403);
    }

    // Allow users to update their own profile, but prevent non-system admins
    // from modifying other admin accounts.
    if (actor.id !== id && !actor.isSystemAdmin) {
      throw new AppError("Forbidden", 403);
    }

    // Only system admins can change privilege-related fields.
    if (
      !actor.isSystemAdmin &&
      (dto.superAdminLevel !== undefined ||
        dto.isSystemAdmin !== undefined ||
        dto.quotationCanCreate !== undefined ||
        dto.quotationCanEdit !== undefined ||
        dto.quotationCanApprove !== undefined ||
        dto.quotationCanExport !== undefined ||
        dto.quotationCanDelete !== undefined ||
        dto.quotationViewOnly !== undefined)
    ) {
      throw new AppError(
        "Only system admins can update level, system admin, or quotation permissions",
        403,
      );
    }

    if (dto.email || dto.phone) {
      const conflict = await adminRepository.findByEmailOrPhone(
        dto.email ?? admin.email,
        dto.phone ?? admin.phone,
        id,
      );
      if (conflict) throw new AppError("Email or phone already in use", 409);
    }

    const updateData: Prisma.UserUpdateInput = {
      ...(dto.name !== undefined && { name: dto.name }),
      ...(dto.email !== undefined && { email: dto.email }),
      ...(dto.phone !== undefined && { phone: dto.phone }),
      ...(dto.dob !== undefined && {
        dob: dto.dob ? parseDobToDate(dto.dob) : null,
      }),
      ...(dto.designation !== undefined && {
        designation: dto.designation,
      }),
      ...(dto.superAdminLevel !== undefined && {
        superAdminLevel: dto.superAdminLevel,
      }),
      ...(dto.isSystemAdmin !== undefined && {
        isSystemAdmin: dto.isSystemAdmin,
      }),
      ...(dto.quotationCanCreate !== undefined && {
        quotationCanCreate: dto.quotationCanCreate,
      }),
      ...(dto.quotationCanEdit !== undefined && {
        quotationCanEdit: dto.quotationCanEdit,
      }),
      ...(dto.quotationCanApprove !== undefined && {
        quotationCanApprove: dto.quotationCanApprove,
      }),
      ...(dto.quotationCanExport !== undefined && {
        quotationCanExport: dto.quotationCanExport,
      }),
      ...(dto.quotationCanDelete !== undefined && {
        quotationCanDelete: dto.quotationCanDelete,
      }),
      ...(dto.quotationViewOnly !== undefined && {
        quotationViewOnly: dto.quotationViewOnly,
      }),
    };

    // Privilege changes must invalidate existing sessions.
    const privilegeChanged =
      (dto.isSystemAdmin !== undefined &&
        dto.isSystemAdmin !== admin.isSystemAdmin) ||
      dto.superAdminLevel !== undefined ||
      dto.quotationCanCreate !== undefined ||
      dto.quotationCanEdit !== undefined ||
      dto.quotationCanApprove !== undefined ||
      dto.quotationCanExport !== undefined ||
      dto.quotationCanDelete !== undefined ||
      dto.quotationViewOnly !== undefined;

    if (privilegeChanged) {
      updateData.tokenVersion = { increment: 1 };
    }

    const updated = await adminRepository.update(id, updateData);

    void AuditService.log({
      action: AuditAction.ADMIN_UPDATED,
      entityType: "User",
      entityId: id,
      performedByUserId: actor.id,
      actorName: actor.name,
      actorType: ActorType.USER,
      detail: dto,
      ipAddress: ip,
    }).catch(console.error);

    return updated;
  }

  async toggleStatus(id: string, actor: JWTPayload, ip?: string) {
    const admin = await this.getAdminById(id);

    if (admin.isSystemAdmin) {
      throw new AppError("Cannot deactivate a system admin account", 403);
    }
    if (id === actor.id) {
      throw new AppError("Cannot toggle your own account status", 400);
    }

    const updated = await adminRepository.update(id, {
      isActive: !admin.isActive,
      // Deactivate/reactivate must revoke outstanding sessions.
      tokenVersion: { increment: 1 },
    });

    void AuditService.log({
      action: AuditAction.ADMIN_UPDATED,
      entityType: "User",
      entityId: id,
      performedByUserId: actor.id,
      actorName: actor.name,
      actorType: ActorType.USER,
      detail: {
        isActive: updated.isActive,
        action: updated.isActive ? "activated" : "deactivated",
      },
      ipAddress: ip,
    }).catch(console.error);

    return updated;
  }

  async deleteAdmin(id: string, actor: JWTPayload, ip?: string) {
    const admin = await this.getAdminById(id);

    if (admin.isSystemAdmin) {
      throw new AppError("Cannot delete a system admin account", 403);
    }
    if (id === actor.id) {
      throw new AppError("Cannot delete your own account", 400);
    }

    await adminRepository.hardDelete(id);

    void AuditService.log({
      action: AuditAction.ADMIN_DELETED,
      entityType: "User",
      entityId: id,
      performedByUserId: actor.id,
      actorName: actor.name,
      actorType: ActorType.USER,
      detail: { email: admin.email },
      ipAddress: ip,
    }).catch(console.error);
  }
}

export default new AdminService();
