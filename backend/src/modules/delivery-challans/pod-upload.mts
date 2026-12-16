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
export const MAX_POD_DOCUMENTS = 5;

export interface PodUploadFile {
  path: string;
  name: string;
}

const upload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, POD_DIR),
    filename: (_req, file, cb) => {
      const ext = path.extname(file.originalname).toLowerCase();
      cb(null, `${randomUUID()}${ext}`);
    },
  }),
  limits: { fileSize: MAX_SIZE, files: MAX_POD_DOCUMENTS },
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

function collectMulterFiles(req: Request): Express.Multer.File[] {
  if (Array.isArray(req.files)) return req.files;
  if (req.files && typeof req.files === "object") {
    return Object.values(req.files).flat();
  }
  return req.file ? [req.file] : [];
}

function unlinkFiles(files: Express.Multer.File[]): void {
  for (const file of files) {
    if (file.path) fs.unlink(file.path, () => {});
  }
}

export function podUploadMiddleware(options: { optional?: boolean } = {}) {
  const { optional = false } = options;
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (optional && !req.is("multipart/form-data")) {
      (req as Request & { podUploads?: PodUploadFile[] }).podUploads = [];
      next();
      return;
    }

    upload.fields([
      { name: "file", maxCount: MAX_POD_DOCUMENTS },
      { name: "files", maxCount: MAX_POD_DOCUMENTS },
    ])(req, _res, (err: unknown) => {
      const files = collectMulterFiles(req);
      if (err) {
        unlinkFiles(files);
        if (err instanceof multer.MulterError && err.code === "LIMIT_FILE_SIZE") {
          next(new AppError("File is too large. Maximum allowed: 10 MB", 400));
          return;
        }
        if (err instanceof multer.MulterError && (err.code === "LIMIT_FILE_COUNT" || err.code === "LIMIT_UNEXPECTED_FILE")) {
          next(new AppError(`Maximum ${MAX_POD_DOCUMENTS} POD documents are allowed`, 400));
          return;
        }
        next(err instanceof AppError ? err : new AppError("POD upload failed", 400));
        return;
      }

      if (files.length > MAX_POD_DOCUMENTS) {
        unlinkFiles(files);
        next(new AppError(`Maximum ${MAX_POD_DOCUMENTS} POD documents are allowed`, 400));
        return;
      }

      if (files.length === 0) {
        if (optional) {
          (req as Request & { podUploads?: PodUploadFile[] }).podUploads = [];
          next();
          return;
        }
        next(new AppError("Select the signed POD file", 400));
        return;
      }

      Promise.resolve().then(async () => {
        const uploads: PodUploadFile[] = [];
        for (const file of files) {
          const ext = path.extname(file.originalname).toLowerCase();
          if (!hasValidSignature(file.path, ext)) {
            throw new AppError("The file content does not match its file type", 400);
          }
          await scanUploadedFileForVirus(file.path);
          uploads.push({
            path: path.relative(BASE_DIR, file.path).split(path.sep).join("/"),
            name: safeOriginalName(file.originalname),
          });
        }
        (req as Request & { podUploads?: PodUploadFile[]; podUpload?: PodUploadFile }).podUploads = uploads;
        (req as Request & { podUpload?: PodUploadFile }).podUpload = uploads[0];
        next();
      }).catch((error: unknown) => {
        unlinkFiles(files);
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

export async function deleteStoredPods(storedPaths: Array<string | null | undefined>): Promise<void> {
  await Promise.all(storedPaths.map((p) => deleteStoredPod(p)));
}
