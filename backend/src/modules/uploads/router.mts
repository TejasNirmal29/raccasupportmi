// src/routes/uploads.routes.mts
import { Router } from "express";
import fs from "fs";
import path from "path";
import authMiddleware, {
  type AuthRequest,
} from "@/middlewares/authMiddleware.mts";
import { AppError } from "@/middlewares/error.middleware.mts";
import { BASE_DIR } from "@/middlewares/upload.mts";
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

async function assertUploadAccess(
  type: string,
  fileName: string,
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
    if (owned) return;
    const attachment = await prisma.expenseAttachment.findFirst({
      where: {
        fileName,
        expense: { submittedByTechId: actor.id },
      },
      select: { id: true },
    });
    if (attachment) return;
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
        (e.receiptUrl ?? []).some((u) => fileNameMatchesStored(u, fileName)) ||
        (e.attachments ?? []).some(
          (a) =>
            fileNameMatchesStored(a.filePath, fileName) ||
            a.fileName === fileName,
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
      (t.proofPhotoUrls ?? []).some((u) => fileNameMatchesStored(u, fileName)),
    );
    if (!match) {
      throw new AppError("Forbidden: ticket proof is not yours", 403);
    }
    return;
  }

  throw new AppError("Forbidden", 403);
}

function _findFileByNameRecursive(
  rootDir: string,
  fileName: string,
): string | null {
  if (!fs.existsSync(rootDir)) return null;

  const stack: string[] = [rootDir];
  while (stack.length > 0) {
    const current = stack.pop();
    if (!current) continue;

    let entries: fs.Dirent[] = [];
    try {
      entries = fs.readdirSync(current, { withFileTypes: true });
    } catch {
      continue;
    }

    for (const entry of entries) {
      const fullPath = path.join(current, entry.name);
      if (entry.isDirectory()) {
        stack.push(fullPath);
        continue;
      }

      if (entry.isFile() && entry.name === fileName) {
        return fullPath;
      }
    }
  }

  return null;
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

    await assertUploadAccess(type, fileName, (req as AuthRequest).user);

    const rootDir = path.join(BASE_DIR, relativeDir);
    if (!rootDir.startsWith(BASE_DIR + path.sep)) {
      throw new AppError("Invalid file path", 400);
    }

    let filePath = path.join(rootDir, fileName);
    if (!filePath.startsWith(BASE_DIR + path.sep)) {
      throw new AppError("Invalid file path", 400);
    }

    if (!fs.existsSync(filePath)) {
      const resolved = _findFileByNameRecursive(rootDir, fileName);
      if (!resolved) {
        throw new AppError("File not found", 404);
      }
      filePath = resolved;
    }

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
