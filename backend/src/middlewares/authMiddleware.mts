import { Request, Response, NextFunction } from "express";
import JWTService, {
  type JWTPayload,
  TokenExpiredAuthError,
  TokenInvalidAuthError,
} from "@/lib/jwt.mts";
import { prisma } from "@/lib/prisma.mts";
import type { AppModule, Role, SuperAdminLevel } from "@prisma/client.ts";
import {
  hasModulePermission,
  loadPermissionsForActor,
  type ModuleAction,
} from "@/lib/module-permissions.mts";
import { isMfaRequiredGlobally } from "@/modules/auth/mfa.service.mts";
import {
  type AuthSessionSnapshot,
  isAuthSessionActive,
  legacyAuthSessionId,
} from "@/modules/auth/session.mts";

// ─── Augment Express Request ──────────────────────────────────────────────────
declare global {
  namespace Express {
    interface Request {
      user: JWTPayload;
    }
  }
}

export interface AuthRequest extends Request {
  user: JWTPayload;
}

function isMfaEnrollmentAllowedPath(req: Request): boolean {
  const url = (req.originalUrl || req.url || "").split("?")[0];
  return (
    /\/auth\/mfa\/(status|setup\/start|setup\/confirm)\/?$/.test(url) ||
    /\/auth\/logout\/?$/.test(url) ||
    /\/auth\/logout-all\/?$/.test(url) ||
    /\/auth\/technician\/clock-out\/?$/.test(url)
  );
}

// ─── Auth Middleware ───────────────────────────────────────────────────────────
// Supports both SUPER_ADMIN (User table) and TECHNICIAN (Technician table).
// Token must carry: { id, role, tokenVersion, ... }
// The `role` field is the single source of truth for which table to query.
const authMiddleware = async (
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  // ── 1. Extract Bearer token ────────────────────────────────────────────────
  const authHeader = req.headers.authorization;

  if (!authHeader?.startsWith("Bearer ")) {
    res
      .status(401)
      .json({ success: false, message: "Unauthorized: No token provided" });
    return;
  }

  const token = authHeader.slice(7).trim();
  if (!token) {
    res
      .status(401)
      .json({ success: false, message: "Unauthorized: No token provided" });
    return;
  }

  // ── 2. Cryptographically verify JWT ───────────────────────────────────────
  let decoded: JWTPayload;
  try {
    decoded = JWTService.verify(token);
  } catch (err) {
    if (err instanceof TokenExpiredAuthError) {
      res
        .status(401)
        .json({ success: false, message: "Unauthorized: Token has expired" });
      return;
    }
    if (err instanceof TokenInvalidAuthError) {
      res
        .status(401)
        .json({ success: false, message: "Unauthorized: Invalid token" });
      return;
    }
    next(err); // Unknown crypto/config failure → 500
    return;
  }

  // ── 3. Validate required payload fields (defense against malformed tokens) ─
  if (
    !decoded.id ||
    !decoded.role ||
    typeof decoded.tokenVersion !== "number" ||
    typeof decoded.exp !== "number" ||
    (decoded.sid !== undefined &&
      (typeof decoded.sid !== "string" || decoded.sid.length < 16))
  ) {
    res
      .status(401)
      .json({
        success: false,
        message: "Unauthorized: Malformed token payload",
      });
    return;
  }

  // ── 4. DB liveness check — role determines which table to hit ─────────────
  // This prevents:
  //   • deleted / deactivated accounts from using old valid JWTs
  //   • token reuse after logout (tokenVersion rotation)
  //   • a TECHNICIAN token being accepted as a SUPER_ADMIN (different tables)
  //   • stale isSystemAdmin claims after demotion
  let dbTokenVersion: number | null = null;
  let dbIsSystemAdmin: boolean | undefined;
  let dbSuperAdminLevel: SuperAdminLevel | null | undefined;
  let mfaEnrolled = false;

  try {
    if (decoded.role === "SUPER_ADMIN") {
      const user = await prisma.user.findFirst({
        where: { id: decoded.id, isActive: true },
        select: {
          tokenVersion: true,
          isSystemAdmin: true,
          superAdminLevel: true,
          mfaEnabled: true,
          totpSecretEncrypted: true,
        },
      });
      dbTokenVersion = user?.tokenVersion ?? null;
      dbIsSystemAdmin = user?.isSystemAdmin;
      dbSuperAdminLevel = user?.superAdminLevel ?? null;
      mfaEnrolled = Boolean(user?.mfaEnabled && user?.totpSecretEncrypted);
    } else if (decoded.role === "TECHNICIAN") {
      const technician = await prisma.technician.findFirst({
        where: { id: decoded.id, isActive: true },
        select: {
          tokenVersion: true,
          mfaEnabled: true,
          totpSecretEncrypted: true,
        },
      });
      dbTokenVersion = technician?.tokenVersion ?? null;
      mfaEnrolled = Boolean(
        technician?.mfaEnabled && technician?.totpSecretEncrypted,
      );
    } else {
      // Unknown role in token — reject hard; never trust it
      res
        .status(401)
        .json({
          success: false,
          message: "Unauthorized: Unknown role in token",
        });
      return;
    }
  } catch (err) {
    next(err); // DB failure → 500, not 401
    return;
  }

  // ── 5. Guard: entity must exist, be active, and token must not be revoked ──
  if (dbTokenVersion === null || dbTokenVersion !== decoded.tokenVersion) {
    res.status(401).json({
      success: false,
      message: "Unauthorized: Session expired. Please log in again",
    });
    return;
  }

  // Every authenticated token maps to one database session. Older access
  // tokens did not carry a session ID, so register them under a stable hash of
  // the signed bearer token after the account/version checks above.
  const sessionId = decoded.sid ?? legacyAuthSessionId(token);
  let session: AuthSessionSnapshot | null = null;
  try {
    session = await prisma.authSession.findUnique({
      where: { id: sessionId },
      select: {
        userId: true,
        technicianId: true,
        expiresAt: true,
        revokedAt: true,
      },
    });

    if (!session && !decoded.sid) {
      try {
        session = await prisma.authSession.create({
          data: {
            id: sessionId,
            expiresAt: new Date(decoded.exp * 1000),
            ...(decoded.role === "SUPER_ADMIN"
              ? { user: { connect: { id: decoded.id } } }
              : { technician: { connect: { id: decoded.id } } }),
          },
          select: {
            userId: true,
            technicianId: true,
            expiresAt: true,
            revokedAt: true,
          },
        });
      } catch (err) {
        // Another simultaneous request may have registered the same legacy
        // token first. Accept only that unique-key race; propagate other DB errors.
        const code =
          err && typeof err === "object" && "code" in err
            ? (err as { code?: string }).code
            : undefined;
        if (code !== "P2002") throw err;
        session = await prisma.authSession.findUnique({
          where: { id: sessionId },
          select: {
            userId: true,
            technicianId: true,
            expiresAt: true,
            revokedAt: true,
          },
        });
      }
    }
  } catch (err) {
    next(err);
    return;
  }

  if (!session || !isAuthSessionActive(session, decoded)) {
    res.status(401).json({
      success: false,
      message: "Unauthorized: Session expired or revoked. Please log in again",
    });
    return;
  }

  // ── 5b. MFA required: unenrolled sessions may only enroll / logout / clock-out
  if (isMfaRequiredGlobally() && !mfaEnrolled && !isMfaEnrollmentAllowedPath(req)) {
    res.status(403).json({
      success: false,
      mfaEnrollmentRequired: true,
      message: "MFA enrollment required before continuing",
    });
    return;
  }

  // ── 6. Attach payload; always prefer DB privilege flags over JWT claims ───
  const user: JWTPayload = {
    ...decoded,
    sid: sessionId,
    isSystemAdmin:
      decoded.role === "SUPER_ADMIN"
        ? Boolean(dbIsSystemAdmin)
        : false,
    superAdminLevel:
      decoded.role === "SUPER_ADMIN" ? (dbSuperAdminLevel ?? null) : null,
  };
  (req as AuthRequest).user = user;
  next();
};

export default authMiddleware;

// ─── Role Guard ───────────────────────────────────────────────────────────────
// Use after authMiddleware. Accepts one or more roles.
// Example: router.delete("/", authMiddleware, requireRole("SUPER_ADMIN"), handler)
export const requireRole =
  (...roles: Role[]) =>
  (req: Request, res: Response, next: NextFunction): void => {
    const user = (req as AuthRequest).user;

    // authMiddleware sets req.user; if somehow missing, reject
    if (!user?.role) {
      res
        .status(403)
        .json({ success: false, message: "Forbidden: Insufficient role" });
      return;
    }

    if (!roles.includes(user.role)) {
      res
        .status(403)
        .json({ success: false, message: "Forbidden: Insufficient role" });
      return;
    }

    next();
  };

// ─── System Admin Guard ───────────────────────────────────────────────────────
// Use after authMiddleware. Only Users with isSystemAdmin: true may proceed.
// Technicians can never pass this guard (they have no isSystemAdmin field).
export const requireSystemAdmin = async (
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  const user = (req as AuthRequest).user;

  if (!user) {
    res.status(401).json({ success: false, message: "Unauthorized" });
    return;
  }

  if (user.role !== "SUPER_ADMIN") {
    res
      .status(403)
      .json({ success: false, message: "Forbidden: System admin only" });
    return;
  }

  try {
    const dbUser = await prisma.user.findFirst({
      where: { id: user.id, isActive: true },
      select: { isSystemAdmin: true },
    });
    if (!dbUser?.isSystemAdmin) {
      res
        .status(403)
        .json({ success: false, message: "Forbidden: System admin only" });
      return;
    }
    user.isSystemAdmin = true;
    next();
  } catch (err) {
    next(err);
  }
};

// ─── Module Permission Guard ──────────────────────────────────────────────────
// Admins + technicians. Technicians are limited to TECH_ALLOWED_MODULES.
// Deletes always require isSystemAdmin.
export const requireModulePermission =
  (module: AppModule, action: ModuleAction) =>
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    const user = (req as AuthRequest).user;

    if (!user) {
      res.status(401).json({ success: false, message: "Unauthorized" });
      return;
    }

    if (user.role !== "SUPER_ADMIN" && user.role !== "TECHNICIAN") {
      res.status(403).json({
        success: false,
        message: `Forbidden: ${action} on ${module}`,
      });
      return;
    }

    if (action === "delete") {
      if (user.role !== "SUPER_ADMIN") {
        res.status(403).json({
          success: false,
          message: "Forbidden: deletes require system admin",
        });
        return;
      }
      if (user.isSystemAdmin) {
        next();
        return;
      }
      try {
        const dbUser = await prisma.user.findFirst({
          where: { id: user.id, isActive: true },
          select: { isSystemAdmin: true },
        });
        if (dbUser?.isSystemAdmin) {
          user.isSystemAdmin = true;
          next();
          return;
        }
        res.status(403).json({
          success: false,
          message: "Forbidden: deletes require system admin",
        });
        return;
      } catch (err) {
        next(err);
        return;
      }
    }

    if (user.role === "SUPER_ADMIN" && user.isSystemAdmin) {
      next();
      return;
    }

    try {
      if (user.role === "TECHNICIAN") {
        const { TECH_ALLOWED_MODULES } = await import(
          "@/lib/module-permissions.mts"
        );
        if (!TECH_ALLOWED_MODULES.has(module)) {
          res.status(403).json({
            success: false,
            message: `Forbidden: technicians cannot access ${module}`,
          });
          return;
        }
      }

      if (user.role === "SUPER_ADMIN") {
        const dbUser = await prisma.user.findFirst({
          where: { id: user.id, isActive: true },
          select: { isSystemAdmin: true, orgRoleId: true },
        });
        if (!dbUser) {
          res.status(401).json({ success: false, message: "Unauthorized" });
          return;
        }
        if (dbUser.isSystemAdmin) {
          next();
          return;
        }
        if (!dbUser.orgRoleId) {
          res.status(403).json({
            success: false,
            message:
              "Forbidden: assign an organization role before accessing modules",
          });
          return;
        }
      }

      const perms = await loadPermissionsForActor(user);
      if (!hasModulePermission(perms, module, action)) {
        res.status(403).json({
          success: false,
          message: `Forbidden: missing ${action} permission on ${module}`,
        });
        return;
      }

      next();
    } catch (err) {
      next(err);
    }
  };

/**
 * Allow if the actor has ANY of the listed module+action grants.
 * Used for shared lookups (e.g. customer search on tickets) so field techs
 * are not blocked by a missing CUSTOMERS.view grant.
 */
export const requireAnyModulePermission =
  (requirements: Array<[AppModule, ModuleAction]>) =>
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    const user = (req as AuthRequest).user;

    if (!user) {
      res.status(401).json({ success: false, message: "Unauthorized" });
      return;
    }

    if (user.role !== "SUPER_ADMIN" && user.role !== "TECHNICIAN") {
      res.status(403).json({
        success: false,
        message: "Forbidden",
      });
      return;
    }

    if (user.role === "SUPER_ADMIN" && user.isSystemAdmin) {
      next();
      return;
    }

    try {
      if (user.role === "SUPER_ADMIN") {
        const dbUser = await prisma.user.findFirst({
          where: { id: user.id, isActive: true },
          select: { isSystemAdmin: true, orgRoleId: true },
        });
        if (!dbUser) {
          res.status(401).json({ success: false, message: "Unauthorized" });
          return;
        }
        if (dbUser.isSystemAdmin) {
          next();
          return;
        }
        if (!dbUser.orgRoleId) {
          res.status(403).json({
            success: false,
            message:
              "Forbidden: assign an organization role before accessing modules",
          });
          return;
        }
      }

      const { TECH_ALLOWED_MODULES } = await import(
        "@/lib/module-permissions.mts"
      );
      const perms = await loadPermissionsForActor(user);
      const allowed = requirements.some(([module, action]) => {
        if (user.role === "TECHNICIAN" && !TECH_ALLOWED_MODULES.has(module)) {
          return false;
        }
        return hasModulePermission(perms, module, action);
      });

      if (!allowed) {
        res.status(403).json({
          success: false,
          message: "Forbidden: missing permission to search this resource",
        });
        return;
      }

      next();
    } catch (err) {
      next(err);
    }
  };

export {
  requireQuotationPermission,
  requireQuotationDelete,
} from "@/modules/quotations/permissions.mts";
