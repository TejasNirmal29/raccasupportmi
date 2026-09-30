import multer from "multer";
import path from "path";
import fs from "fs";
import { randomUUID } from "crypto";
import type { Request, Response, NextFunction } from "express";
import { AppError } from "@/middlewares/error.middleware.mts";
import { BASE_DIR, scanUploadedFileForVirus } from "@/middlewares/upload.mts";

export const POD_DIR = path.join(BASE_DIR, "delivery-challans", "pod");
fs.mkdirSync(POD_DIR, { recursive: true });

const TYPES: Record<string, { mime: string; signatures: string[] }> = {
  ".pdf": { mime: "application/pdf", signatures: ["%PDF-"] },
  ".jpg": { mime: "image/jpeg", signatures: ["\xff\xd8\xff"] },
  ".jpeg": { mime: "image/jpeg", signatures: ["\xff\xd8\xff"] },
  ".png": { mime: "image/png", signatures: ["\x89PNG\r\n\x1a\n"] },
  ".webp": { mime: "image/webp", signatures: ["RIFF"] },
};
const MAX_SIZE = 10 * 1024 * 1024;

const upload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, POD_DIR),
    filename: (_req, file, cb) => {
      const ext = path.extname(file.originalname).toLowerCase();
      cb(null, `${randomUUID()}${ext}`);
    },
  }),
  limits: { fileSize: MAX_SIZE, files: 1 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (!TYPES[ext] || TYPES[ext].mime !== file.mimetype) {
      cb(new AppError("Only valid PDF, JPG, PNG, or WEBP files are allowed", 400));
      return;
    }
    cb(null, true);
  },
});

function safeOriginalName(name: string): string {
  const base = name.split(/[\\/]/).pop()?.replace(/[\x00-\x1f\x7f]/g, "").trim() ?? "";
  return base.slice(0, 180) || "signed-pod";
}

function hasValidSignature(filePath: string, ext: string): boolean {
  const descriptor = TYPES[ext];
  if (!descriptor) return false;
  const fd = fs.openSync(filePath, "r");
  try {
    const bytes = Buffer.alloc(12);
    const read = fs.readSync(fd, bytes, 0, bytes.length, 0);
    const signature = bytes.subarray(0, read).toString("latin1");
    if (ext === ".webp") return signature.startsWith("RIFF") && signature.slice(8, 12) === "WEBP";
    return descriptor.signatures.some((value) => signature.startsWith(value));
  } finally {
    fs.closeSync(fd);
  }
}

export function podUploadMiddleware() {
  return (req: Request, _res: Response, next: NextFunction): void => {
    upload.single("file")(req, _res, (err: unknown) => {
      if (err) {
        if (req.file?.path) fs.unlink(req.file.path, () => {});
        if (err instanceof multer.MulterError && err.code === "LIMIT_FILE_SIZE") {
          next(new AppError("File is too large. Maximum allowed: 10 MB", 400));
          return;
        }
        next(err instanceof AppError ? err : new AppError("POD upload failed", 400));
        return;
      }
      if (!req.file) {
        next(new AppError("Select the signed POD file", 400));
        return;
      }

      const file = req.file;
      const ext = path.extname(file.originalname).toLowerCase();
      Promise.resolve().then(async () => {
        if (!hasValidSignature(file.path, ext)) {
          throw new AppError("The file content does not match its file type", 400);
        }
        await scanUploadedFileForVirus(file.path);
        (req as Request & { podUpload?: { path: string; name: string } }).podUpload = {
          path: path.relative(BASE_DIR, file.path).split(path.sep).join("/"),
          name: safeOriginalName(file.originalname),
        };
        next();
      }).catch((error: unknown) => {
        fs.unlink(file.path, () => {});
        next(error instanceof AppError ? error : new AppError("POD file failed security scanning", 400));
      });
    });
  };
}

export function resolvePodAbsolutePath(storedPath: string | null | undefined): string | null {
  if (!storedPath) return null;
  const normalized = storedPath.replace(/\\/g, "/");
  if (normalized.startsWith("/") || normalized.split("/").includes("..")) return null;
  const resolved = path.resolve(BASE_DIR, ...normalized.split("/"));
  const base = path.resolve(POD_DIR);
  return resolved.startsWith(base + path.sep) ? resolved : null;
}

export async function deleteStoredPod(storedPath?: string | null): Promise<void> {
  const absolute = resolvePodAbsolutePath(storedPath);
  if (absolute) await fs.promises.unlink(absolute).catch(() => {});
}
