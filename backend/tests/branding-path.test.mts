import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { resolveBrandingAbsolutePath } from "../src/modules/quotations/branding-upload.mts";
import { BASE_DIR } from "../src/middlewares/upload.mts";
import path from "node:path";

describe("branding path confinement", () => {
  it("resolves paths under upload base", () => {
    const resolved = resolveBrandingAbsolutePath("quotations/branding/logo.png");
    assert.ok(resolved);
    assert.ok(resolved!.startsWith(path.resolve(BASE_DIR)));
  });

  it("rejects path traversal", () => {
    assert.equal(
      resolveBrandingAbsolutePath("../../etc/passwd"),
      null,
    );
    assert.equal(resolveBrandingAbsolutePath(""), null);
    assert.equal(resolveBrandingAbsolutePath(null), null);
  });
});

describe("upload path confinement", () => {
  it("rejects traversal for safe upload resolve", async () => {
    const { resolveSafeUploadAbsolutePath } = await import(
      "../src/middlewares/upload.mts"
    );
    assert.equal(resolveSafeUploadAbsolutePath("../../etc/passwd"), null);
    assert.equal(resolveSafeUploadAbsolutePath("/etc/passwd"), null);
    assert.equal(resolveSafeUploadAbsolutePath("customers/gst/../x"), null);
    const ok = resolveSafeUploadAbsolutePath("customers/gst/doc.pdf");
    assert.ok(ok);
    assert.ok(ok.startsWith(path.resolve(BASE_DIR)));
  });
});
