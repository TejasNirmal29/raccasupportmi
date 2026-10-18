import path from "node:path";
import { AppError } from "@/middlewares/error.middleware.mts";

export const MAX_IRAVYA_ATTACHMENT_BYTES = 10 * 1024 * 1024;

const ATTACHMENT_TYPES: Record<string, { mime: string; signature: (buffer: Buffer) => boolean }> = {
  ".pdf": { mime: "application/pdf", signature: (buffer) => buffer.subarray(0, 5).toString("ascii") === "%PDF-" },
  ".jpg": { mime: "image/jpeg", signature: (buffer) => buffer.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff])) },
  ".jpeg": { mime: "image/jpeg", signature: (buffer) => buffer.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff])) },
  ".png": { mime: "image/png", signature: (buffer) => buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) },
  ".webp": { mime: "image/webp", signature: (buffer) => buffer.subarray(0, 4).toString("ascii") === "RIFF" && buffer.subarray(8, 12).toString("ascii") === "WEBP" },
  ".docx": { mime: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", signature: isZip },
  ".xlsx": { mime: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", signature: isZip },
};

const ALLOWED_ATTACHMENT_MIME_TYPES = new Set(Object.values(ATTACHMENT_TYPES).map(({ mime }) => mime));

export function trustedAttachmentContentType(mimeType: string | null | undefined): string {
  const normalized = mimeType?.split(";", 1)[0]?.trim().toLowerCase();
  return normalized && ALLOWED_ATTACHMENT_MIME_TYPES.has(normalized) ? normalized : "application/octet-stream";
}

function isZip(buffer: Buffer): boolean {
  return buffer.length >= 4 && buffer[0] === 0x50 && buffer[1] === 0x4b && (
    (buffer[2] === 0x03 && buffer[3] === 0x04) ||
    (buffer[2] === 0x05 && buffer[3] === 0x06) ||
    (buffer[2] === 0x07 && buffer[3] === 0x08)
  );
}

export function isAllowedOfferAttachmentMetadata(originalName: string, mimeType: string): boolean {
  const descriptor = ATTACHMENT_TYPES[path.extname(originalName).toLowerCase()];
  return Boolean(descriptor && descriptor.mime === mimeType.toLowerCase());
}

export function validateOfferAttachment(file: Express.Multer.File): { fileName: string; mimeType: string } {
  const ext = path.extname(file.originalname).toLowerCase();
  const descriptor = ATTACHMENT_TYPES[ext];
  if (!descriptor || descriptor.mime !== file.mimetype.toLowerCase() || !descriptor.signature(file.buffer)) {
    throw new AppError("Only valid PDF, JPG, PNG, WEBP, DOCX, or XLSX files are allowed", 400);
  }
  const baseName = path.basename(file.originalname).replace(/[\x00-\x1f\x7f]/g, "").trim();
  return { fileName: baseName.slice(0, 180) || `customer-file${ext}`, mimeType: descriptor.mime };
}

export function mapUpstreamOfferUploadError(status: number, payload: unknown): { statusCode: number; message: string } {
  const actionableStatuses = new Set([400, 403, 409, 413]);
  const statusCode = actionableStatuses.has(status) ? status : 502;
  const upstreamMessage = payload && typeof payload === "object" && "message" in payload
    && typeof payload.message === "string"
    ? payload.message
    : "";
  const cleanMessage = upstreamMessage.replace(/[\x00-\x1f\x7f]/g, " ").trim().slice(0, 240);
  if (statusCode === 502 || !cleanMessage) {
    return { statusCode: 502, message: `Bidmi file upload failed (HTTP ${status})` };
  }
  return { statusCode, message: `Bidmi rejected the file: ${cleanMessage}` };
}

export async function readResponseBodyWithLimit(
  response: Response,
  maxBytes = MAX_IRAVYA_ATTACHMENT_BYTES,
): Promise<Buffer> {
  const declaredLength = Number(response.headers.get("content-length"));
  if (Number.isFinite(declaredLength) && declaredLength > maxBytes) {
    throw new AppError("Bidmi attachment exceeds the 10 MB download limit", 502);
  }
  if (!response.body) throw new AppError("Bidmi attachment response was empty", 502);

  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel();
        throw new AppError("Bidmi attachment exceeds the 10 MB download limit", 502);
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  return Buffer.concat(chunks.map((chunk) => Buffer.from(chunk)), total);
}
