// src/routes/uploads.routes.mts
import { Router } from "express";
import fs from "fs";
import path from "path";
import authMiddleware, {
  type AuthRequest,
} from "@/middlewares/authMiddleware.mts";
import { AppError } from "@/middlewares/error.middleware.mts";
import { BASE_DIR } from "@/middlewares/upload.mts";
import mime from "mime-types";
import type { Role } from "@prisma/client.ts";

const router = Router();

const TYPE_PATH_MAP: Record<string, string> = {
  gst: path.join("customers", "gst"),
  proof: path.join("tickets", "proofs"),
  invoice: path.join("warranties", "invoices"),
  expense: path.join("expenses", "receipts"),
  receipt: path.join("expenses", "receipts"),
} as const;

/** Types only SUPER_ADMIN may download. */
const SUPER_ADMIN_ONLY_TYPES = new Set([
  "gst",
  "invoice",
  "expense",
  "receipt",
]);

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

function assertUploadDownloadRole(
  type: string,
  role: Role | undefined,
): void {
  if (!role) {
    throw new AppError("Forbidden", 403);
  }
  if (SUPER_ADMIN_ONLY_TYPES.has(type)) {
    if (role !== "SUPER_ADMIN") {
      throw new AppError(
        "Forbidden: only administrators can download this file type",
        403,
      );
    }
    return;
  }
  // Ticket proofs: admins and technicians (field work).
  if (type === "proof") {
    if (role !== "SUPER_ADMIN" && role !== "TECHNICIAN") {
      throw new AppError("Forbidden", 403);
    }
    return;
  }
  throw new AppError("Forbidden", 403);
}

router.get("/:type/:filename", authMiddleware, (req, res, next) => {
  try {
    const type = req.params.type as string;
    const relativeDir = TYPE_PATH_MAP[type];

    if (!relativeDir) {
      throw new AppError(
        "Invalid type. Use 'gst', 'proof', 'invoice', 'expense', or 'receipt'.",
        400,
      );
    }

    assertUploadDownloadRole(type, (req as AuthRequest).user?.role);

    // Prevent path traversal
    const fileName = path.basename(req.params.filename as string);
    if (!fileName || fileName !== req.params.filename) {
      throw new AppError("Invalid filename", 400);
    }

    const rootDir = path.join(BASE_DIR, relativeDir);
    if (!rootDir.startsWith(BASE_DIR + path.sep)) {
      throw new AppError("Invalid file path", 400);
    }

    // First try legacy flat structure; then fall back to recursive search for sharded uploads.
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

    // Extra safety check
    if (!filePath.startsWith(BASE_DIR + path.sep)) {
      throw new AppError("Invalid file path", 400);
    }

    // Set correct MIME
    const contentType = mime.lookup(filePath) || "application/octet-stream";

    res.setHeader("Content-Type", contentType);

    // Inline for images/PDF, download for others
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
