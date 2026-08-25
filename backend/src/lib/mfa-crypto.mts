// src/lib/mfa-crypto.mts
import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";

const ALGO = "aes-256-gcm";
const IV_LEN = 12;

function resolveKey(): Buffer {
  const dedicated = process.env.MFA_ENCRYPTION_KEY?.trim();
  if (dedicated) {
    return createHash("sha256").update(dedicated).digest();
  }

  if (process.env.NODE_ENV === "production" || process.env.APP_ENV === "staging" || process.env.APP_ENV === "production") {
    throw new Error(
      "MFA_ENCRYPTION_KEY must be set in production/staging (do not reuse JWT_SECRET)",
    );
  }

  const fallback = process.env.JWT_SECRET?.trim() || "";
  if (!fallback) {
    throw new Error("MFA_ENCRYPTION_KEY or JWT_SECRET must be set to encrypt MFA secrets");
  }
  console.warn(
    "[mfa-crypto] MFA_ENCRYPTION_KEY unset — falling back to JWT_SECRET (dev only)",
  );
  return createHash("sha256").update(fallback).digest();
}

/** Encrypt plaintext → base64(iv|tag|ciphertext) */
export function encryptSecret(plaintext: string): string {
  const key = resolveKey();
  const iv = randomBytes(IV_LEN);
  const cipher = createCipheriv(ALGO, key, iv);
  const enc = Buffer.concat([
    cipher.update(plaintext, "utf8"),
    cipher.final(),
  ]);
  const tag = cipher.getAuthTag();
  return Buffer.concat([iv, tag, enc]).toString("base64");
}

/** Decrypt base64(iv|tag|ciphertext) → plaintext */
export function decryptSecret(payload: string): string {
  const key = resolveKey();
  const buf = Buffer.from(payload, "base64");
  if (buf.length < IV_LEN + 16 + 1) {
    throw new Error("Invalid encrypted MFA secret");
  }
  const iv = buf.subarray(0, IV_LEN);
  const tag = buf.subarray(IV_LEN, IV_LEN + 16);
  const data = buf.subarray(IV_LEN + 16);
  const decipher = createDecipheriv(ALGO, key, iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(data), decipher.final()]).toString(
    "utf8",
  );
}
