// src/routes/uploads.routes.mts
import { Router } from "express";
import fs from "fs";
import path from "path";
import authMiddleware from "@/middlewares/authMiddleware.mts";
import { AppError } from "@/middlewares/error.middleware.mts";
import { BASE_DIR } from "@/middlewares/upload.mts";
import mime from "mime-types";

const router = Router();

// Match your upload.mts structure
const TYPE_PATH_MAP: Record<string, string> = {
  gst: path.join("customers", "gst"),
  proof: path.join("tickets", "proofs"),
  invoice: path.join("warranties", "invoices"), // ← add this
} as const;

router.get("/:type/:filename", authMiddleware, (req, res, next) => {
  try {
    const type = req.params.type as string;
    const relativeDir = TYPE_PATH_MAP[type];

    if (!relativeDir) {
      throw new AppError("Invalid type. Use 'gst' or 'proof'.", 400);
    }

    // Prevent path traversal
    const fileName = path.basename(req.params.filename as string);
    if (!fileName || fileName !== req.params.filename) {
      throw new AppError("Invalid filename", 400);
    }

    // Build full path
    const filePath = path.join(BASE_DIR, relativeDir, fileName);

    // Extra safety check
    if (!filePath.startsWith(BASE_DIR + path.sep)) {
      throw new AppError("Invalid file path", 400);
    }

    if (!fs.existsSync(filePath)) {
      throw new AppError("File not found", 404);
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
