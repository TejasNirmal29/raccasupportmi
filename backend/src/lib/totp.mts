// src/lib/totp.mts
import { generateSecret, generateURI, verify } from "otplib";
import QRCode from "qrcode";
import { createHash, randomBytes } from "node:crypto";
import BcryptService from "@/lib/brcypt.mts";

const ISSUER =
  process.env.MFA_ISSUER?.trim() ||
  process.env.APP_NAME?.trim() ||
  "Racca SupportMi";

/** Prevent reuse of the same TOTP within the validity window (in-memory). */
const usedTotp = new Map<string, number>();
const TOTP_REPLAY_TTL_MS = 90_000;

function pruneUsedTotp(now: number) {
  if (usedTotp.size < 200) return;
  for (const [k, exp] of usedTotp) {
    if (exp <= now) usedTotp.delete(k);
  }
}

function markTotpUsed(secret: string, token: string): boolean {
  const now = Date.now();
  pruneUsedTotp(now);
  const key = createHash("sha256")
    .update(`${secret}:${token}`)
    .digest("hex");
  const exp = usedTotp.get(key);
  if (exp && exp > now) return false;
  usedTotp.set(key, now + TOTP_REPLAY_TTL_MS);
  return true;
}

export function generateTotpSecret(): string {
  return generateSecret();
}

export function buildOtpAuthUrl(accountName: string, secret: string): string {
  return generateURI({
    issuer: ISSUER,
    label: accountName,
    secret,
  });
}

export async function buildQrDataUrl(otpauthUrl: string): Promise<string> {
  return QRCode.toDataURL(otpauthUrl, {
    errorCorrectionLevel: "M",
    margin: 1,
    width: 220,
  });
}

export async function verifyTotpCode(
  secret: string,
  code: string,
): Promise<boolean> {
  const normalized = String(code || "").replace(/\s+/g, "");
  if (!/^\d{6}$/.test(normalized)) return false;
  try {
    const result = await verify({ secret, token: normalized });
    if (!result?.valid) return false;
    return markTotpUsed(secret, normalized);
  } catch {
    return false;
  }
}

const BACKUP_COUNT = 10;

/** Generate plaintext backup codes (shown once) + bcrypt hashes for storage. */
export async function generateBackupCodes(): Promise<{
  codes: string[];
  hashes: string[];
}> {
  const codes: string[] = [];
  const hashes: string[] = [];
  for (let i = 0; i < BACKUP_COUNT; i++) {
    // 64 bits entropy, readable groups: XXXX-XXXX-XXXX
    const raw = randomBytes(8).toString("hex").toUpperCase();
    const code = `${raw.slice(0, 4)}-${raw.slice(4, 8)}-${raw.slice(8, 12)}`;
    codes.push(code);
    hashes.push(await BcryptService.hashPassword(code.replace(/-/g, "")));
  }
  return { codes, hashes };
}

export async function consumeBackupCode(
  code: string,
  hashesJson: string | null | undefined,
): Promise<string[] | null> {
  if (!hashesJson) return null;
  let hashes: string[];
  try {
    hashes = JSON.parse(hashesJson) as string[];
  } catch {
    return null;
  }
  if (!Array.isArray(hashes) || !hashes.length) return null;

  const normalized = String(code || "")
    .replace(/[\s-]+/g, "")
    .toUpperCase();
  for (let i = 0; i < hashes.length; i++) {
    const ok = await BcryptService.comparePassword(normalized, hashes[i]);
    if (ok) {
      return hashes.filter((_, idx) => idx !== i);
    }
  }
  return null;
}

export function serializeBackupHashes(hashes: string[]): string {
  return JSON.stringify(hashes);
}
