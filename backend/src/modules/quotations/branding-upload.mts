import multer from "multer";
import path from "path";
import fs from "fs";
import sharp from "sharp";
import type { Request, Response, NextFunction } from "express";
import { AppError } from "@/middlewares/error.middleware.mts";
import {
  BASE_DIR,
  scanUploadedFileForVirus,
} from "@/middlewares/upload.mts";

export const BRANDING_DIR = path.join(BASE_DIR, "quotations", "branding");
export const ATTACHMENTS_DIR = path.join(BASE_DIR, "quotations", "attachments");

if (!fs.existsSync(BRANDING_DIR)) {
  fs.mkdirSync(BRANDING_DIR, { recursive: true });
}
if (!fs.existsSync(ATTACHMENTS_DIR)) {
  fs.mkdirSync(ATTACHMENTS_DIR, { recursive: true });
}

export const BRANDING_SLOTS = {
  logo: "logoPath",
  letterhead: "letterheadPath",
  footer: "footerImagePath",
} as const;

export type BrandingSlot = keyof typeof BRANDING_SLOTS;

const ALLOWED_MIME = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
]);
const ALLOWED_EXT = new Set([".jpg", ".jpeg", ".png", ".webp"]);
const MAX_BRANDING_SIZE = 2 * 1024 * 1024;

const ATTACHMENT_MIME = new Set([
  "application/pdf",
  "image/jpeg",
  "image/png",
  "image/webp",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.ms-excel",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
]);
const ATTACHMENT_EXT = new Set([
  ".pdf",
  ".jpg",
  ".jpeg",
  ".png",
  ".webp",
  ".doc",
  ".docx",
  ".xls",
  ".xlsx",
]);
const MAX_ATTACHMENT_SIZE = 10 * 1024 * 1024;

const brandingUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_BRANDING_SIZE, files: 1 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (!ALLOWED_MIME.has(file.mimetype) || !ALLOWED_EXT.has(ext)) {
      cb(new AppError("Only JPG, PNG, or WEBP images are allowed", 400));
      return;
    }
    cb(null, true);
  },
});

async function validateAndStoreBrandingImage(
  file: Express.Multer.File,
  slot: BrandingSlot,
): Promise<string> {
  const metadata = await sharp(file.buffer, { failOn: "error" }).metadata();
  const width = metadata.width ?? 0;
  const height = metadata.height ?? 0;

  if (width <= 0 || height <= 0) {
    throw new AppError("The uploaded file is not a valid image", 400);
  }

  const timestamp = Date.now();
  const ext = path.extname(file.originalname).toLowerCase();
  const filename = `${slot}-${timestamp}${ext}`;
  await fs.promises.writeFile(path.join(BRANDING_DIR, filename), file.buffer);
  return path.posix.join("quotations", "branding", filename);
}

const attachmentStorage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, ATTACHMENTS_DIR),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const base = path
      .basename(file.originalname, ext)
      .replace(/[^a-zA-Z0-9_-]/g, "_")
      .slice(0, 60);
    cb(null, `${base}-${Date.now()}${ext || ""}`);
  },
});

const attachmentUpload = multer({
  storage: attachmentStorage,
  limits: { fileSize: MAX_ATTACHMENT_SIZE, files: 1 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const mime = file.mimetype.toLowerCase();
    if (!ATTACHMENT_EXT.has(ext) || !ATTACHMENT_MIME.has(mime)) {
      cb(
        new AppError(
          "Only PDF, images (JPG/PNG/WEBP), Word, or Excel files are allowed",
          400,
        ),
      );
      return;
    }
    cb(null, true);
  },
});

export function resolveBrandingSlot(slot: string): BrandingSlot | null {
  if (slot in BRANDING_SLOTS) return slot as BrandingSlot;
  return null;
}

export function brandingUploadMiddleware() {
  return (req: Request, res: Response, next: NextFunction): void => {
    const slot = resolveBrandingSlot(String(req.params.slot ?? ""));
    if (!slot) {
      next(new AppError("Invalid branding slot", 400));
      return;
    }

    brandingUpload.single("file")(req, res, (err: unknown) => {
      if (err instanceof multer.MulterError) {
        if (err.code === "LIMIT_FILE_SIZE") {
          next(new AppError("File is too large. Maximum allowed: 2 MB", 400));
          return;
        }
        next(new AppError(`Upload error: ${err.message}`, 400));
        return;
      }
      if (err) {
        next(err instanceof AppError ? err : new AppError(String(err), 400));
        return;
      }
      if (!req.file) {
        next(new AppError("No file uploaded", 400));
        return;
      }

      validateAndStoreBrandingImage(req.file, slot)
        .then((storedPath) => {
          (
            req as Request & {
              brandingPath?: string;
              brandingSlot?: BrandingSlot;
            }
          ).brandingPath = storedPath;
          (
            req as Request & {
              brandingPath?: string;
              brandingSlot?: BrandingSlot;
            }
          ).brandingSlot = slot;
          next();
        })
        .catch((error: unknown) => {
          next(
            error instanceof AppError
              ? error
              : new AppError("Could not process branding image", 400),
          );
        });
    });
  };
}

export function quotationAttachmentUploadMiddleware() {
  return (req: Request, res: Response, next: NextFunction): void => {
    attachmentUpload.single("file")(req, res, (err: unknown) => {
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
        next(new AppError("No file uploaded", 400));
        return;
      }

      const filePath = req.file.path;
      scanUploadedFileForVirus(filePath)
        .then(() => {
          const relativePath = path
            .relative(BASE_DIR, filePath)
            .split(path.sep)
            .join("/");

          (req as Request & { attachmentPath?: string }).attachmentPath =
            relativePath;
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

/** Resolve a stored relative upload path under BASE_DIR; reject path escape. */
export function resolveBrandingAbsolutePath(
  storedPath?: string | null,
): string | null {
  if (!storedPath?.trim()) return null;
  const normalized = storedPath.replace(/\//g, path.sep).replace(/^[/\\]+/, "");
  const resolved = path.resolve(BASE_DIR, normalized);
  const base = path.resolve(BASE_DIR);
  if (resolved !== base && !resolved.startsWith(base + path.sep)) {
    return null;
  }
  return resolved;
}
