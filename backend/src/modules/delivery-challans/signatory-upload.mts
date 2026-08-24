import multer from "multer";
import path from "path";
import fs from "fs";
import sharp from "sharp";
import type { Request, Response, NextFunction } from "express";
import { AppError } from "@/middlewares/error.middleware.mts";
import { BASE_DIR } from "@/middlewares/upload.mts";
import { resolveBrandingAbsolutePath } from "@/modules/quotations/branding-upload.mts";

export const SIGNATORY_DIR = path.join(BASE_DIR, "delivery-challans", "signatory");
export const SETTINGS_DIR = path.join(BASE_DIR, "delivery-challans", "settings");

if (!fs.existsSync(SIGNATORY_DIR)) {
  fs.mkdirSync(SIGNATORY_DIR, { recursive: true });
}
if (!fs.existsSync(SETTINGS_DIR)) {
  fs.mkdirSync(SETTINGS_DIR, { recursive: true });
}

const ALLOWED_MIME = new Set(["image/jpeg", "image/png", "image/webp"]);
const ALLOWED_EXT = new Set([".jpg", ".jpeg", ".png", ".webp"]);
const MAX_SIZE = 2 * 1024 * 1024;

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_SIZE, files: 1 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (!ALLOWED_MIME.has(file.mimetype) || !ALLOWED_EXT.has(ext)) {
      cb(new AppError("Only JPG, PNG, or WEBP images are allowed", 400));
      return;
    }
    cb(null, true);
  },
});

async function storeSignatoryImage(file: Express.Multer.File): Promise<string> {
  const metadata = await sharp(file.buffer, { failOn: "error" }).metadata();
  if (!(metadata.width ?? 0) || !(metadata.height ?? 0)) {
    throw new AppError("The uploaded file is not a valid image", 400);
  }
  const ext = path.extname(file.originalname).toLowerCase();
  const filename = `signatory-${Date.now()}${ext}`;
  await fs.promises.writeFile(path.join(SIGNATORY_DIR, filename), file.buffer);
  return path.posix.join("delivery-challans", "signatory", filename);
}

export function signatoryUploadMiddleware() {
  return (req: Request, res: Response, next: NextFunction): void => {
    upload.single("file")(req, res, (err: unknown) => {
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
      storeSignatoryImage(req.file)
        .then((storedPath) => {
          (req as Request & { signatoryPath?: string }).signatoryPath =
            storedPath;
          next();
        })
        .catch((error: unknown) => {
          next(
            error instanceof AppError
              ? error
              : new AppError("Could not process signature image", 400),
          );
        });
    });
  };
}

export function settingsImageUploadMiddleware(slot: "letterhead" | "signatory") {
  return (req: Request, res: Response, next: NextFunction): void => {
    upload.single("file")(req, res, (err: unknown) => {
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
      const ext = path.extname(req.file.originalname).toLowerCase();
      sharp(req.file.buffer, { failOn: "error" })
        .metadata()
        .then(async (metadata) => {
          if (!(metadata.width ?? 0) || !(metadata.height ?? 0)) {
            throw new AppError("The uploaded file is not a valid image", 400);
          }
          const filename = `${slot}-${Date.now()}${ext}`;
          await fs.promises.writeFile(
            path.join(SETTINGS_DIR, filename),
            req.file!.buffer,
          );
          (req as Request & { settingsImagePath?: string }).settingsImagePath =
            path.posix.join("delivery-challans", "settings", filename);
          next();
        })
        .catch((error: unknown) => {
          next(
            error instanceof AppError
              ? error
              : new AppError("Could not process image", 400),
          );
        });
    });
  };
}

export function resolveSignatoryAbsolutePath(
  storedPath?: string | null,
): string | null {
  return resolveBrandingAbsolutePath(storedPath);
}

export async function deleteStoredSignatory(
  storedPath?: string | null,
): Promise<void> {
  const abs = resolveSignatoryAbsolutePath(storedPath);
  if (!abs || !fs.existsSync(abs)) return;
  await fs.promises.unlink(abs).catch(() => {});
}
