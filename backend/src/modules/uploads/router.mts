// src/routes/uploads.routes.mts
import { Router } from "express";
import fs from "fs";
import path from "path";
import authMiddleware, {
  type AuthRequest,
} from "@/middlewares/authMiddleware.mts";
import { AppError } from "@/middlewares/error.middleware.mts";
import {
  BASE_DIR,
  resolveSafeUploadAbsolutePath,
} from "@/middlewares/upload.mts";
import { prisma } from "@/lib/prisma.mts";
import mime from "mime-types";
import type { JWTPayload } from "@/lib/jwt.mts";

const router = Router();

const TYPE_PATH_MAP: Record<string, string> = {
  gst: path.join("customers", "gst"),
  proof: path.join("tickets", "proofs"),
  invoice: path.join("warranties", "invoices"),
  expense: path.join("expenses", "receipts"),
  receipt: path.join("expenses", "receipts"),
} as const;

function fileNameMatchesStored(stored: string, fileName: string): boolean {
  if (!stored) return false;
  const base = path.basename(stored.replace(/\\/g, "/"));
  return base === fileName || stored.endsWith(`/${fileName}`) || stored === fileName;
}

function normalizeStoredPath(stored: string): string {
  return stored.replace(/\\/g, "/").replace(/^\/+/, "");
}

function storedPathMatchesRequested(
  stored: string,
  fileName: string,
  requestedPath?: string,
): boolean {
  if (!fileNameMatchesStored(stored, fileName)) return false;
  if (!requestedPath) return true;
  return normalizeStoredPath(stored) === normalizeStoredPath(requestedPath);
}

function getTimestampShard(fileName: string): string | null {
  const match = /^(?:receipt|expense-doc)-(\d{13})-\d+\.[a-z0-9]+$/i.exec(
    fileName,
  );
  if (!match) return null;

  const date = new Date(Number(match[1]));
  if (Number.isNaN(date.getTime())) return null;

  return path.join(
    `${date.getUTCFullYear()}`,
    `${date.getUTCMonth() + 1}`.padStart(2, "0"),
    `${date.getUTCDate()}`.padStart(2, "0"),
    `${date.getUTCHours()}`.padStart(2, "0"),
  );
}

function resolveUploadFilePath(
  rootDir: string,
  fileName: string,
  requestedPath?: string,
): string {
  const candidates = requestedPath
    ? [resolveSafeUploadAbsolutePath(requestedPath)]
    : [
        path.join(rootDir, fileName),
        ...(getTimestampShard(fileName)
          ? [path.join(rootDir, getTimestampShard(fileName)!, fileName)]
          : []),
      ];

  for (const candidate of candidates) {
    if (
      candidate &&
      candidate.startsWith(rootDir + path.sep) &&
      path.basename(candidate) === fileName &&
      fs.existsSync(candidate) &&
      fs.statSync(candidate).isFile()
    ) {
      return candidate;
    }
  }

  throw new AppError("File not found", 404);
}

async function assertUploadAccess(
  type: string,
  fileName: string,
  requestedPath: string | undefined,
  actor: JWTPayload | undefined,
): Promise<void> {
  if (!actor?.role) throw new AppError("Forbidden", 403);

  if (type === "gst" || type === "invoice") {
    if (actor.role !== "SUPER_ADMIN") {
      throw new AppError(
        "Forbidden: only administrators can download this file type",
        403,
      );
    }
    return;
  }

  if (type === "expense" || type === "receipt") {
    if (actor.role === "SUPER_ADMIN") return;
    if (actor.role !== "TECHNICIAN") throw new AppError("Forbidden", 403);

    const owned = await prisma.expenseReport.findFirst({
      where: {
        submittedByTechId: actor.id,
        receiptUrl: { has: fileName },
      },
      select: { id: true, receiptUrl: true },
    });
    // Also match basename when stored as relative path
    if (
      owned &&
      (!requestedPath ||
        owned.receiptUrl.some((stored) =>
          storedPathMatchesRequested(stored, fileName, requestedPath),
        ))
    )
      return;
    const attachment = await prisma.expenseAttachment.findFirst({
      where: {
        fileName,
        expense: { submittedByTechId: actor.id },
      },
      select: { id: true },
    });
    if (attachment && !requestedPath) return;
    const candidates = await prisma.expenseReport.findMany({
      where: { submittedByTechId: actor.id },
      select: {
        id: true,
        receiptUrl: true,
        attachments: { select: { filePath: true, fileName: true } },
      },
      take: 200,
    });
    const match = candidates.some(
      (e) =>
        (e.receiptUrl ?? []).some((u) =>
          storedPathMatchesRequested(u, fileName, requestedPath),
        ) ||
        (e.attachments ?? []).some(
          (a) =>
            storedPathMatchesRequested(a.filePath, fileName, requestedPath) ||
            (!requestedPath && a.fileName === fileName),
        ),
    );
    if (!match) {
      throw new AppError("Forbidden: expense receipt is not yours", 403);
    }
    return;
  }

  if (type === "proof") {
    if (actor.role === "SUPER_ADMIN") return;
    if (actor.role !== "TECHNICIAN") throw new AppError("Forbidden", 403);

    const assigned = await prisma.ticket.findMany({
      where: {
        OR: [
          { technicianId: actor.id },
          { ticketAssignments: { some: { technicianId: actor.id } } },
        ],
      },
      select: { id: true, proofPhotoUrls: true },
      take: 300,
    });
    const match = assigned.some((t) =>
      (t.proofPhotoUrls ?? []).some((u) =>
        storedPathMatchesRequested(u, fileName, requestedPath),
      ),
    );
    if (!match) {
      throw new AppError("Forbidden: ticket proof is not yours", 403);
    }
    return;
  }

  throw new AppError("Forbidden", 403);
}

router.get("/:type/:filename", authMiddleware, async (req, res, next) => {
  try {
    const type = req.params.type as string;
    const relativeDir = TYPE_PATH_MAP[type];

    if (!relativeDir) {
      throw new AppError(
        "Invalid type. Use 'gst', 'proof', 'invoice', 'expense', or 'receipt'.",
        400,
      );
    }

    const fileName = path.basename(req.params.filename as string);
    if (!fileName || fileName !== req.params.filename) {
      throw new AppError("Invalid filename", 400);
    }

    const requestedPath =
      typeof req.query.path === "string" ? req.query.path : undefined;

    await assertUploadAccess(
      type,
      fileName,
      requestedPath,
      (req as AuthRequest).user,
    );

    const rootDir = path.join(BASE_DIR, relativeDir);
    if (!rootDir.startsWith(BASE_DIR + path.sep)) {
      throw new AppError("Invalid file path", 400);
    }

    const filePath = resolveUploadFilePath(rootDir, fileName, requestedPath);

    if (!filePath.startsWith(BASE_DIR + path.sep)) {
      throw new AppError("Invalid file path", 400);
    }

    const contentType = mime.lookup(filePath) || "application/octet-stream";

    res.setHeader("Content-Type", contentType);

    if (contentType.startsWith("image/") || contentType === "application/pdf") {
      res.setHeader("Content-Disposition", "inline");
    } else {
      res.setHeader(
        "Content-Disposition",
        `attachment; filename="${fileName}"`,
      );
    }

    res.sendFile(filePath);
  } catch (error) {
    next(error);
  }
});

export default router;
