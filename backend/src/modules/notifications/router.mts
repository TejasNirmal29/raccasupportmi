// src/modules/notification/router.mts
//
// Single set of routes for BOTH Super Admins (Notification table)
// and Technicians (TechNotification table).
// The actor's role — carried in the JWT — determines which table is hit.

import { Router, Request, Response } from "express";
import { prisma } from "@/lib/prisma.mts";
import authenticate, {
  type AuthRequest,
} from "@/middlewares/authMiddleware.mts";
import HttpResponse from "@/utils/response.mts";
import asyncHandler from "@/lib/asyncHandler.mts";

const router = Router();
router.use(authenticate);

// ─────────────────────────────────────────────────────────────────────────────
// Helpers
// ─────────────────────────────────────────────────────────────────────────────

type Role = "SUPER_ADMIN" | "TECHNICIAN";

/**
 * Returns the correct Prisma delegate based on the caller's role.
 * Super Admins → `notifications`   (Notification model)
 * Technicians  → `tech_notifications` (TechNotification model)
 */
function getDelegate(role: Role) {
  if (role === "SUPER_ADMIN") return prisma.notification;
  if (role === "TECHNICIAN") return prisma.techNotification;
  return null;
}

const NOTIFICATION_SELECT = {
  id: true,
  type: true,
  title: true,
  body: true,
  isRead: true,
  entityType: true,
  entityId: true,
  createdAt: true,
} as const;

// ─────────────────────────────────────────────────────────────────────────────
// GET /api/notifications?page=1&limit=20&unreadOnly=false
// ─────────────────────────────────────────────────────────────────────────────
router.get(
  "/",
  asyncHandler(async (req: Request, res: Response) => {
    const actor = (req as AuthRequest).user;
    const delegate = getDelegate(actor.role as Role);
    if (!delegate) return HttpResponse.forbidden(res, "Forbidden");

    const page = Math.max(1, parseInt(req.query.page as string) || 1);
    const limit = Math.min(
      50,
      Math.max(1, parseInt(req.query.limit as string) || 20),
    );
    const unreadOnly = req.query.unreadOnly === "true";
    const skip = (page - 1) * limit;

    const where = {
      recipientId: actor.id,
      ...(unreadOnly ? { isRead: false } : {}),
    };

    const [notifications, total] = await Promise.all([
      (delegate as any).findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip,
        take: limit,
        select: NOTIFICATION_SELECT,
      }),
      (delegate as any).count({ where }),
    ]);

    return HttpResponse.ok(
      res,
      {
        data: notifications,
        meta: {
          page,
          limit,
          total,
          totalPages: Math.ceil(total / limit),
          hasMore: skip + limit < total,
        },
      },
      "Notifications fetched successfully",
    );
  }),
);

// ─────────────────────────────────────────────────────────────────────────────
// GET /api/notifications/unread-count
// ─────────────────────────────────────────────────────────────────────────────
router.get(
  "/unread-count",
  asyncHandler(async (req: Request, res: Response) => {
    const actor = (req as AuthRequest).user;
    const delegate = getDelegate(actor.role as Role);
    if (!delegate) return HttpResponse.forbidden(res, "Forbidden");

    const count = await (delegate as any).count({
      where: { recipientId: actor.id, isRead: false },
    });

    return HttpResponse.ok(res, { count }, "Unread count fetched");
  }),
);

// ─────────────────────────────────────────────────────────────────────────────
// POST /api/notifications/read  — mark specific ids as read
// Body: { ids: string[] }
// ─────────────────────────────────────────────────────────────────────────────
router.post(
  "/read",
  asyncHandler(async (req: Request, res: Response) => {
    const actor = (req as AuthRequest).user;
    const delegate = getDelegate(actor.role as Role);
    if (!delegate) return HttpResponse.forbidden(res, "Forbidden");

    const { ids } = req.body as { ids?: string[] };
    if (!Array.isArray(ids) || ids.length === 0) {
      return HttpResponse.badRequest(res, "ids must be a non-empty array");
    }

    const { count } = await (delegate as any).updateMany({
      where: { id: { in: ids }, recipientId: actor.id, isRead: false },
      data: { isRead: true },
    });

    return HttpResponse.ok(
      res,
      { updated: count },
      "Notifications marked as read",
    );
  }),
);

// ─────────────────────────────────────────────────────────────────────────────
// POST /api/notifications/read-all  — mark every unread as read
// ─────────────────────────────────────────────────────────────────────────────
router.post(
  "/read-all",
  asyncHandler(async (req: Request, res: Response) => {
    const actor = (req as AuthRequest).user;
    const delegate = getDelegate(actor.role as Role);
    if (!delegate) return HttpResponse.forbidden(res, "Forbidden");

    const { count } = await (delegate as any).updateMany({
      where: { recipientId: actor.id, isRead: false },
      data: { isRead: true },
    });

    return HttpResponse.ok(
      res,
      { updated: count },
      "All notifications marked as read",
    );
  }),
);

export default router;
