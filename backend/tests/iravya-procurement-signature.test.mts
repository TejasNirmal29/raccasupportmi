import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { describe, it } from "node:test";
import { isValidWebhookSignature } from "../src/modules/iravya-procurement/signature.mts";

const secret = "local-test-secret-that-is-long-enough-32-chars";

function signedRequest(bodyText: string, path = "/api/v1/iravya-procurement/webhook/subscription-sync", timestamp = 1_800_000_000) {
  const idempotencyKey = "test-delivery-001";
  const method = "POST";
  const signature = createHmac("sha256", secret)
    .update(`${timestamp}.${idempotencyKey}.${method}.${path}.${bodyText}`)
    .digest("hex");
  const headers: Record<string, string> = {
    "x-iravya-timestamp": String(timestamp),
    "x-iravya-signature": signature,
    "idempotency-key": idempotencyKey,
  };
  return {
    method,
    originalUrl: path,
    rawBody: Buffer.from(bodyText),
    get(name: string) { return headers[name.toLowerCase()]; },
  };
}

describe("Iravya webhook HMAC verification", () => {
  const nowSeconds = 1_800_000_000;

  it("accepts the exact signed request body and path", () => {
    assert.equal(isValidWebhookSignature(signedRequest('{"updates":[]}'), secret, nowSeconds), true);
  });

  it("rejects body or URL tampering", () => {
    const request = signedRequest('{"updates":[]}');
    request.rawBody = Buffer.from('{"updates":[1]}');
    assert.equal(isValidWebhookSignature(request, secret, nowSeconds), false);
    const wrongPath = signedRequest('{"updates":[]}');
    wrongPath.originalUrl = "/other";
    assert.equal(isValidWebhookSignature(wrongPath, secret, nowSeconds), false);
  });

  it("rejects stale timestamps, weak secrets, and missing raw bytes", () => {
    assert.equal(isValidWebhookSignature(signedRequest("{}", undefined, nowSeconds - 301), secret, nowSeconds), false);
    assert.equal(isValidWebhookSignature(signedRequest("{}"), "short", nowSeconds), false);
    const missingBody = signedRequest("{}");
    delete missingBody.rawBody;
    assert.equal(isValidWebhookSignature(missingBody, secret, nowSeconds), false);
  });
});
