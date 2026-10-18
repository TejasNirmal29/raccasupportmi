import { createHmac, timingSafeEqual } from "node:crypto";

type SignedWebhookRequest = {
  method: string;
  originalUrl: string;
  rawBody?: Buffer;
  get(name: string): string | undefined;
};

export function isValidWebhookSignature(req: SignedWebhookRequest, secret: string, nowSeconds = Date.now() / 1000): boolean {
  const timestamp = req.get("x-iravya-timestamp") ?? "";
  const signature = req.get("x-iravya-signature") ?? "";
  const idempotencyKey = req.get("idempotency-key") ?? "";
  const timestampNumber = Number(timestamp);
  if (secret.trim().length < 32 || !req.rawBody || !idempotencyKey || idempotencyKey.length > 200
    || !Number.isSafeInteger(timestampNumber) || Math.abs(nowSeconds - timestampNumber) > 300
    || !/^[a-f0-9]{64}$/i.test(signature)) return false;

  const expected = createHmac("sha256", secret)
    .update(`${timestamp}.${idempotencyKey}.${req.method.toUpperCase()}.${req.originalUrl}.${req.rawBody.toString("utf8")}`)
    .digest();
  const received = Buffer.from(signature, "hex");
  return received.length === expected.length && timingSafeEqual(received, expected);
}
