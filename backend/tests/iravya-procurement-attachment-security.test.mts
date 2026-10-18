import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  isAllowedOfferAttachmentMetadata,
  mapUpstreamOfferUploadError,
  readResponseBodyWithLimit,
  trustedAttachmentContentType,
  validateOfferAttachment,
} from "../src/modules/iravya-procurement/attachment-security.mts";

function uploadFile(name: string, mime: string, buffer: Buffer): Express.Multer.File {
  return { originalname: name, mimetype: mime, buffer } as Express.Multer.File;
}

describe("Iravya procurement attachment security", () => {
  it("requires an allowed extension and matching MIME type", () => {
    assert.equal(isAllowedOfferAttachmentMetadata("offer.pdf", "application/pdf"), true);
    assert.equal(isAllowedOfferAttachmentMetadata("offer.svg", "image/svg+xml"), false);
    assert.equal(isAllowedOfferAttachmentMetadata("offer.pdf", "text/html"), false);
  });

  it("rejects content whose signature does not match the declared file type", () => {
    assert.throws(
      () => validateOfferAttachment(uploadFile("offer.pdf", "application/pdf", Buffer.from("<html>"))),
      /Only valid PDF/,
    );
  });

  it("accepts matching content and strips unsafe path/control characters from names", () => {
    const result = validateOfferAttachment(uploadFile("../offer\u0000.pdf", "application/pdf", Buffer.from("%PDF-1.7")));
    assert.equal(result.fileName, "offer.pdf");
    assert.equal(result.mimeType, "application/pdf");
  });

  it("preserves actionable upload validation errors from Bidmi", () => {
    assert.deepEqual(
      mapUpstreamOfferUploadError(400, { success: false, message: "A service offer can include up to 5 files" }),
      { statusCode: 400, message: "Bidmi rejected the file: A service offer can include up to 5 files" },
    );
    assert.deepEqual(
      mapUpstreamOfferUploadError(400, { message: "Invalid file\nPlease retry" }),
      { statusCode: 400, message: "Bidmi rejected the file: Invalid file Please retry" },
    );
  });

  it("keeps unexpected upstream server errors generic", () => {
    assert.deepEqual(
      mapUpstreamOfferUploadError(500, { message: "Database connection string leaked" }),
      { statusCode: 502, message: "Bidmi file upload failed (HTTP 500)" },
    );
  });

  it("aborts responses that exceed the byte limit even without Content-Length", async () => {
    const response = new Response(new Uint8Array([1, 2, 3, 4]));
    await assert.rejects(() => readResponseBodyWithLimit(response, 3), /exceeds the 10 MB download limit/);
  });

  it("rejects an excessive declared Content-Length before buffering", async () => {
    const response = new Response("small", { headers: { "content-length": "20" } });
    await assert.rejects(() => readResponseBodyWithLimit(response, 10), /exceeds the 10 MB download limit/);
  });

  it("uses only supported declared MIME types for proxied downloads", () => {
    assert.equal(trustedAttachmentContentType("application/pdf"), "application/pdf");
    assert.equal(trustedAttachmentContentType("image/jpeg"), "image/jpeg");
    assert.equal(trustedAttachmentContentType("Application/PDF; charset=utf-8"), "application/pdf");
    assert.equal(trustedAttachmentContentType("text/html"), "application/octet-stream");
    assert.equal(trustedAttachmentContentType(null), "application/octet-stream");
  });
});
