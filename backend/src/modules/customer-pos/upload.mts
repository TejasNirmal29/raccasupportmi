// src/modules/customer-pos/upload.mts

import multer from "multer";
import path from "path";
import fs from "fs";
import type { Request, Response, NextFunction } from "express";
import { AppError } from "@/middlewares/error.middleware.mts";
import {
  BASE_DIR,
  scanUploadedFileForVirus,
} from "@/middlewares/upload.mts";

export const CUSTOMER_PO_DIR = path.join(BASE_DIR, "customer-pos");

if (!fs.existsSync(CUSTOMER_PO_DIR)) {
  fs.mkdirSync(CUSTOMER_PO_DIR, { recursive: true });
}

const ALLOWED_MIME = new Set([
  "application/pdf",
  "image/jpeg",
  "image/png",
  "image/webp",
]);
const ALLOWED_EXT = new Set([".pdf", ".jpg", ".jpeg", ".png", ".webp"]);
const MAX_SIZE = 10 * 1024 * 1024;

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, CUSTOMER_PO_DIR),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const stamp = `${Date.now()}-${Math.round(Math.random() * 1e9)}`;
    cb(null, `${stamp}${ext}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: MAX_SIZE, files: 1 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (!ALLOWED_MIME.has(file.mimetype) || !ALLOWED_EXT.has(ext)) {
      cb(new AppError("Only PDF, JPG, PNG, or WEBP files are allowed", 400));
      return;
    }
    cb(null, true);
  },
});

/** Optional single-file upload for customer PO create/edit (field name: file). */
export function customerPoUploadMiddleware() {
  return (req: Request, res: Response, next: NextFunction): void => {
    upload.single("file")(req, res, (err: unknown) => {
      if (err instanceof multer.MulterError) {
        if (req.file?.path) fs.unlink(req.file.path, () => {});
        if (err.code === "LIMIT_FILE_SIZE") {
          next(new AppError("File is too large. Maximum allowed: 10 MB", 400));
          return;
        }
        next(new AppError(`Upload error: ${err.message}`, 400));
        return;
      }
      if (err instanceof Error) {
        if (req.file?.path) fs.unlink(req.file.path, () => {});
        next(err instanceof AppError ? err : new AppError(err.message, 400));
        return;
      }

      if (!req.file) {
        next();
        return;
      }

      const filePath = req.file.path;
      scanUploadedFileForVirus(filePath)
        .then(() => {
          const relativePath = path
            .relative(BASE_DIR, filePath)
            .split(path.sep)
            .join("/");
          (
            req as Request & {
              customerPoFilePath?: string;
              customerPoFileName?: string;
            }
          ).customerPoFilePath = relativePath;
          (
            req as Request & {
              customerPoFilePath?: string;
              customerPoFileName?: string;
            }
          ).customerPoFileName = req.file!.originalname;
          next();
        })
        .catch((scanErr: unknown) => {
          fs.unlink(filePath, () => {});
          next(
            scanErr instanceof AppError
              ? scanErr
              : new AppError("Upload rejected by security scan", 400),
          );
        });
    });
  };
}

/**
 * Resolves a Customer PO attachment path confined (both lexically and via realpath)
 * to CUSTOMER_PO_DIR. Rejects symlinks, traversal, and outside files with 400;
 * throws 404 when the file does not exist on disk.
 */
export function resolveConfinedCustomerPoFilePath(
  relativePath: string,
): string {
  const normalized = relativePath.replace(/\\/g, "/").replace(/^\/+/, "");
  if (!normalized) {
    throw new AppError("Invalid file path", 400);
  }

  const customerPoRoot = path.resolve(CUSTOMER_PO_DIR);
  const resolved = path.resolve(BASE_DIR, normalized);
  if (!resolved.startsWith(customerPoRoot + path.sep)) {
    throw new AppError("Invalid file path", 400);
  }

  let stat: fs.Stats;
  try {
    stat = fs.lstatSync(resolved);
  } catch (err: unknown) {
    if ((err as NodeJS.ErrnoException)?.code === "ENOENT") {
      throw new AppError("Attached file not found on disk", 404);
    }
    throw err;
  }

  if (stat.isSymbolicLink() || !stat.isFile()) {
    throw new AppError("Invalid file path", 400);
  }

  const rootRealPath = fs.realpathSync(customerPoRoot);
  const targetRealPath = fs.realpathSync(resolved);
  if (!targetRealPath.startsWith(rootRealPath + path.sep)) {
    throw new AppError("Invalid file path", 400);
  }

  return targetRealPath;
}

/**
 * Safely deletes a Customer PO attachment confined to CUSTOMER_PO_DIR.
 * Avoids path traversal and symlink escapes, and tolerates ENOENT.
 */
export function safeUnlinkCustomerPoFile(
  relativePath: string | null | undefined,
): void {
  if (!relativePath) return;
  const normalized = relativePath.replace(/\\/g, "/").replace(/^\/+/, "");
  if (!normalized) return;

  const customerPoRoot = path.resolve(CUSTOMER_PO_DIR);
  const resolved = path.resolve(BASE_DIR, normalized);
  if (!resolved.startsWith(customerPoRoot + path.sep)) {
    return;
  }

  try {
    const stat = fs.lstatSync(resolved);
    if (stat.isSymbolicLink() || !stat.isFile()) {
      return;
    }

    const rootRealPath = fs.realpathSync(customerPoRoot);
    const targetRealPath = fs.realpathSync(resolved);
    if (!targetRealPath.startsWith(rootRealPath + path.sep)) {
      return;
    }

    fs.unlinkSync(targetRealPath);
  } catch (err: unknown) {
    if ((err as NodeJS.ErrnoException)?.code !== "ENOENT") {
      console.error("[customer-pos] Failed to unlink old attachment:", err);
    }
  }
}
