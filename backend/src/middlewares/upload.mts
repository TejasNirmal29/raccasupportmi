// src/middlewares/upload.mts
import multer, { type FileFilterCallback } from "multer";
import sharp from "sharp";
import path from "path";
import fs from "fs";
import type { Request, Response, NextFunction } from "express";
import { AppError } from "@/middlewares/error.middleware.mts";

// ─── Directories ───────────────────────────────────────────────────────────────
const rawBaseDir =
  process.env.UPLOAD_BASE_DIR ?? path.join(process.cwd(), "../data/uploads");

export const BASE_DIR = path.isAbsolute(rawBaseDir)
  ? rawBaseDir
  : path.resolve(process.cwd(), rawBaseDir);

const UPLOAD_DIRS = {
  customer: path.join(BASE_DIR, "customers", "gst"),
  ticketProof: path.join(BASE_DIR, "tickets", "proofs"),
} as const;

Object.values(UPLOAD_DIRS).forEach((dir) => {
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
});

// ─── Limits ────────────────────────────────────────────────────────────────────
const GST_SIZE_LIMIT = 2 * 1024 * 1024; // 2 MB
const PROOF_SIZE_LIMIT = 5 * 1024 * 1024; // 5 MB (pre-compression)
const MAX_PROOF_FILES = 5;

// ─── Allowed types ─────────────────────────────────────────────────────────────
const GST_MIME = new Set([
  "application/pdf",
  "image/jpeg",
  "image/png",
  "image/webp",
]);
const GST_EXT = new Set([".pdf", ".jpg", ".jpeg", ".png", ".webp"]);
const IMG_MIME = new Set(["image/jpeg", "image/png", "image/webp"]);
const IMG_EXT = new Set([".jpg", ".jpeg", ".png", ".webp"]);

// ─── File filters ──────────────────────────────────────────────────────────────
const gstFileFilter = (
  _req: Request,
  file: Express.Multer.File,
  cb: FileFilterCallback,
): void => {
  const ext = path.extname(file.originalname).toLowerCase();
  const mime = file.mimetype.toLowerCase();
  if (!GST_EXT.has(ext) || !GST_MIME.has(mime)) {
    cb(
      new Error(
        "Only PDF, JPG, PNG, and WEBP files are allowed for GST documents",
      ),
    );
    return;
  }
  cb(null, true);
};

const proofFileFilter = (
  _req: Request,
  file: Express.Multer.File,
  cb: FileFilterCallback,
): void => {
  const ext = path.extname(file.originalname).toLowerCase();
  const mime = file.mimetype.toLowerCase();
  if (!IMG_EXT.has(ext) || !IMG_MIME.has(mime)) {
    cb(
      new Error("Only JPG, PNG, and WEBP images are allowed for proof photos"),
    );
    return;
  }
  cb(null, true);
};

// ─── Multer instances ──────────────────────────────────────────────────────────
const uploadCustomerGst = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, UPLOAD_DIRS.customer),
    filename: (_req, file, cb) => {
      const ext = path.extname(file.originalname).toLowerCase();
      cb(
        null,
        `gst-customer-${Date.now()}-${Math.round(Math.random() * 1e9)}${ext}`,
      );
    },
  }),
  fileFilter: gstFileFilter,
  limits: { fileSize: GST_SIZE_LIMIT, files: 1, fields: 20 },
}).single("gstDocument");

// Memory storage — sharp compresses before hitting disk
const uploadTicketProofsToMemory = multer({
  storage: multer.memoryStorage(),
  fileFilter: proofFileFilter,
  limits: { fileSize: PROOF_SIZE_LIMIT, files: MAX_PROOF_FILES, fields: 20 },
}).array("proofPhotos", MAX_PROOF_FILES);

// ─── Sharp compression helper ──────────────────────────────────────────────────
async function compressAndSave(file: Express.Multer.File): Promise<string> {
  const ext = path.extname(file.originalname).toLowerCase();
  const filename = `ticket-proof-${Date.now()}-${Math.round(Math.random() * 1e9)}${ext}`;
  const outPath = path.join(UPLOAD_DIRS.ticketProof, filename);

  let pipeline = sharp(file.buffer).resize({
    width: 1600,
    height: 1600,
    fit: "inside",
    withoutEnlargement: true,
  });

  if (ext === ".jpg" || ext === ".jpeg")
    pipeline = pipeline.jpeg({ quality: 75, mozjpeg: true });
  else if (ext === ".png") pipeline = pipeline.png({ compressionLevel: 8 });
  else if (ext === ".webp") pipeline = pipeline.webp({ quality: 75 });

  await pipeline.toFile(outPath);
  return path.relative(BASE_DIR, outPath).split(path.sep).join("/");
}

// ─── Middleware: GST upload ────────────────────────────────────────────────────
export function gstUploadMiddleware() {
  return (req: Request, res: Response, next: NextFunction): void => {
    uploadCustomerGst(req, res, (err: unknown) => {
      if (err instanceof multer.MulterError) {
        if (req.file?.path) _deleteFile(req.file.path);
        if (err.code === "LIMIT_FILE_SIZE")
          return next(
            new AppError(
              "File is too large. Maximum allowed: 2 MB for GST documents.",
              400,
            ),
          );
        return next(new AppError(`Upload error: ${err.message}`, 400));
      }
      if (err instanceof Error) {
        if (req.file?.path) _deleteFile(req.file.path);
        return next(new AppError(err.message, 400));
      }

      if (!req.file) return next(); // optional field

      if (req.file.size > GST_SIZE_LIMIT) {
        _deleteFile(req.file.path);
        const mime = req.file.mimetype.toLowerCase();
        return next(
          new AppError(
            `${mime === "application/pdf" ? "PDF" : "Image"} must be smaller than 2 MB. ` +
              `Uploaded: ${(req.file.size / 1024 / 1024).toFixed(2)} MB.`,
            400,
          ),
        );
      }

      // Set gstImageUrl in body for controller/DTO to pick up
      req.body.gstImageUrl = path
        .relative(BASE_DIR, req.file.path)
        .split(path.sep)
        .join("/");
      next();
    });
  };
}

// ─── Middleware: ticket proof uploads ─────────────────────────────────────────
export function ticketProofUploadMiddleware() {
  return (req: Request, res: Response, next: NextFunction): void => {
    uploadTicketProofsToMemory(req, res, async (err: unknown) => {
      if (err instanceof multer.MulterError) {
        if (err.code === "LIMIT_FILE_SIZE")
          return next(
            new AppError(`Each proof photo must be smaller than 5 MB.`, 400),
          );
        if (err.code === "LIMIT_FILE_COUNT")
          return next(
            new AppError(
              `Maximum ${MAX_PROOF_FILES} proof photos per request.`,
              400,
            ),
          );
        return next(new AppError(`Upload error: ${err.message}`, 400));
      }
      if (err instanceof Error) return next(new AppError(err.message, 400));

      const files = (req.files as Express.Multer.File[] | undefined) ?? [];
      if (files.length === 0) return next(); // optional field

      try {
        // Compress all images concurrently
        const urls = await Promise.all(files.map(compressAndSave));
        req.body.proofPhotoUrls = urls;
        next();
      } catch (e) {
        return next(
          new AppError(`Image processing failed: ${(e as Error).message}`, 500),
        );
      }
    });
  };
}

// ─── Delete helpers ────────────────────────────────────────────────────────────
export function deleteGstFile(storedPath: string | null | undefined): void {
  if (!storedPath) return;
  _deleteFile(path.join(BASE_DIR, storedPath.replace(/\//g, path.sep)));
}

export function deleteProofFiles(
  storedPaths: string[] | null | undefined,
): void {
  if (!storedPaths?.length) return;
  storedPaths.forEach((p) =>
    _deleteFile(path.join(BASE_DIR, p.replace(/\//g, path.sep))),
  );
}

// ─── Error cleanup (register in global error middleware chain) ─────────────────
export function cleanupUploadOnError(
  err: unknown,
  req: Request,
  res: Response,
  next: NextFunction,
): void {
  // GST: disk storage — delete if written
  if (req.file?.path) _deleteFile(req.file.path);
  // Proof photos: memoryStorage — no disk files to clean up here,
  // but compressAndSave failures are caught inside the middleware itself.
  next(err);
}

// ─── Internal ─────────────────────────────────────────────────────────────────
function _deleteFile(filePath: string): void {
  fs.unlink(filePath, (e) => {
    if (e && e.code !== "ENOENT")
      process.stderr.write(
        `[upload] Failed to delete: ${filePath} — ${e.message}\n`,
      );
  });
}
