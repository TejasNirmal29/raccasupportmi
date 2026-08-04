import { Request, Response, NextFunction } from "express";
import { prisma } from "@/lib/prisma.mts";
import type { AuthRequest } from "@/middlewares/authMiddleware.mts";
import type { JWTPayload } from "@/lib/jwt.mts";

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
}

export async function loadQuotationPermsForActor(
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
    return { ...user, isTechnician: false };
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
    };
  }

  return null;
}

/** @deprecated Prefer loadQuotationPermsForActor — kept for callers that only have user id (admin). */
export async function loadQuotationPerms(
  userId: string,
): Promise<QuotationUserPerms | null> {
  return loadQuotationPermsForActor({ id: userId, role: "SUPER_ADMIN" });
}

export function hasQuotationPermission(
  perms: QuotationUserPerms,
  permission: QuotationPermission,
): boolean {
  if (perms.isSystemAdmin) return true;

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
      // Quotation delete is system-admin only (quotationCanDelete flag is ignored).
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
