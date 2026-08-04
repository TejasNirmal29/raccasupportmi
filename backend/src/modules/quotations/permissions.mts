/**
 * Quotation permissions — prefer OrgRole QUOTATIONS module grants.
 * Legacy quotationCan* flags are a temporary fallback when grants are empty.
 */
import { Request, Response, NextFunction } from "express";
import { AppModule } from "@prisma/client.ts";
import { prisma } from "@/lib/prisma.mts";
import type { AuthRequest } from "@/middlewares/authMiddleware.mts";
import type { JWTPayload } from "@/lib/jwt.mts";
import {
  loadPermissionsForActor,
  type ModuleGrant,
  type ModulePermissionsMap,
} from "@/lib/module-permissions.mts";

export type QuotationPermission =
  | "view"
  | "create"
  | "edit"
  | "approve"
  | "export"
  | "delete";

export interface QuotationUserPerms {
  isSystemAdmin: boolean;
  isTechnician: boolean;
  quotationCanCreate: boolean;
  quotationCanEdit: boolean;
  quotationCanApprove: boolean;
  quotationCanExport: boolean;
  quotationCanDelete: boolean;
  quotationViewOnly: boolean;
  /** True when resolved from OrgRole module grants. */
  fromModuleGrants: boolean;
}

function grantHasAny(g: ModuleGrant | undefined): boolean {
  if (!g) return false;
  return g.canView || g.canCreate || g.canEdit || g.canApprove;
}

function fromModuleGrant(
  grants: ModulePermissionsMap,
  isSystemAdmin: boolean,
  isTechnician: boolean,
): QuotationUserPerms | null {
  const g = grants[AppModule.QUOTATIONS];
  if (!grantHasAny(g) && !isSystemAdmin) return null;
  return {
    isSystemAdmin,
    isTechnician,
    quotationCanCreate: Boolean(g?.canCreate),
    quotationCanEdit: Boolean(g?.canEdit),
    quotationCanApprove: Boolean(g?.canApprove),
    // Export maps to view or edit per plan
    quotationCanExport: Boolean(g?.canView || g?.canEdit),
    quotationCanDelete: false,
    quotationViewOnly: Boolean(
      g?.canView && !g?.canCreate && !g?.canEdit && !g?.canApprove,
    ),
    fromModuleGrants: true,
  };
}

async function loadLegacyFlags(
  actor: Pick<JWTPayload, "id" | "role">,
): Promise<QuotationUserPerms | null> {
  if (actor.role === "SUPER_ADMIN") {
    const user = await prisma.user.findFirst({
      where: { id: actor.id, isActive: true },
      select: {
        isSystemAdmin: true,
        quotationCanCreate: true,
        quotationCanEdit: true,
        quotationCanApprove: true,
        quotationCanExport: true,
        quotationCanDelete: true,
        quotationViewOnly: true,
      },
    });
    if (!user) return null;
    return { ...user, isTechnician: false, fromModuleGrants: false };
  }

  if (actor.role === "TECHNICIAN") {
    const tech = await prisma.technician.findFirst({
      where: { id: actor.id, isActive: true },
      select: {
        quotationCanCreate: true,
        quotationCanEdit: true,
        quotationCanExport: true,
      },
    });
    if (!tech) return null;
    return {
      isSystemAdmin: false,
      isTechnician: true,
      quotationCanCreate: tech.quotationCanCreate,
      quotationCanEdit: tech.quotationCanEdit,
      quotationCanApprove: false,
      quotationCanExport: tech.quotationCanExport,
      quotationCanDelete: false,
      quotationViewOnly: false,
      fromModuleGrants: false,
    };
  }

  return null;
}

export async function loadQuotationPermsForActor(
  actor: Pick<JWTPayload, "id" | "role"> & { isSystemAdmin?: boolean },
): Promise<QuotationUserPerms | null> {
  const grants = await loadPermissionsForActor(actor as JWTPayload);
  const isSystemAdmin = Boolean(actor.isSystemAdmin);

  const fromGrants = fromModuleGrant(
    grants,
    isSystemAdmin,
    actor.role === "TECHNICIAN",
  );
  if (fromGrants) return fromGrants;

  // Temporary fallback: legacy boolean flags when module grants are empty
  return loadLegacyFlags(actor);
}

/** @deprecated Prefer loadQuotationPermsForActor */
export async function loadQuotationPerms(
  userId: string,
): Promise<QuotationUserPerms | null> {
  return loadQuotationPermsForActor({
    id: userId,
    role: "SUPER_ADMIN",
    isSystemAdmin: undefined,
  });
}

export function hasQuotationPermission(
  perms: QuotationUserPerms,
  permission: QuotationPermission,
): boolean {
  if (perms.isSystemAdmin) return true;

  if (perms.fromModuleGrants) {
    switch (permission) {
      case "view":
        return (
          perms.quotationCanCreate ||
          perms.quotationCanEdit ||
          perms.quotationCanApprove ||
          perms.quotationCanExport ||
          perms.quotationViewOnly
        );
      case "create":
        return perms.quotationCanCreate;
      case "edit":
        return perms.quotationCanEdit;
      case "approve":
        return perms.quotationCanApprove;
      case "export":
        return perms.quotationCanExport;
      case "delete":
        return false;
      default:
        return false;
    }
  }

  if (perms.isTechnician) {
    const hasAnyAccess =
      perms.quotationCanCreate ||
      perms.quotationCanEdit ||
      perms.quotationCanExport;
    switch (permission) {
      case "view":
        return hasAnyAccess;
      case "create":
        return perms.quotationCanCreate;
      case "edit":
        return perms.quotationCanEdit;
      case "export":
        return perms.quotationCanExport;
      case "approve":
      case "delete":
        return false;
      default:
        return false;
    }
  }

  if (perms.quotationViewOnly) {
    if (permission === "view") return true;
    if (permission === "export") return perms.quotationCanExport;
    return false;
  }
  switch (permission) {
    case "view":
      return true;
    case "create":
      return perms.quotationCanCreate;
    case "edit":
      return perms.quotationCanEdit;
    case "approve":
      return perms.quotationCanApprove;
    case "export":
      return perms.quotationCanExport;
    case "delete":
      return false;
    default:
      return false;
  }
}

export const requireQuotationPermission =
  (permission: QuotationPermission) =>
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    const authUser = (req as AuthRequest).user;
    if (!authUser?.id || !authUser.role) {
      res.status(401).json({ success: false, message: "Unauthorized" });
      return;
    }

    const perms = await loadQuotationPermsForActor(authUser);
    if (!perms) {
      res.status(401).json({ success: false, message: "Unauthorized" });
      return;
    }

    if (!hasQuotationPermission(perms, permission)) {
      res.status(403).json({
        success: false,
        message: `Forbidden: missing quotation ${permission} permission`,
      });
      return;
    }

    next();
  };

/** Delete requires system admin only. */
export const requireQuotationDelete = async (
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  const authUser = (req as AuthRequest).user;
  if (!authUser?.id) {
    res.status(401).json({ success: false, message: "Unauthorized" });
    return;
  }

  const perms = await loadQuotationPermsForActor(authUser);
  if (!perms) {
    res.status(401).json({ success: false, message: "Unauthorized" });
    return;
  }

  if (perms.isSystemAdmin) {
    next();
    return;
  }

  res.status(403).json({
    success: false,
    message: "Forbidden: only system admins can delete quotations",
  });
};
