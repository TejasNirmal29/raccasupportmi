import { createHash, randomUUID } from "node:crypto";
import type { Role } from "@prisma/client.ts";

export interface AuthSessionActor {
  id: string;
  role: Role;
}

export interface AuthSessionSnapshot {
  userId: string | null;
  technicianId: string | null;
  expiresAt: Date;
  revokedAt: Date | null;
}

export function createAuthSessionId(): string {
  return randomUUID();
}

/** Stable per-token identity used only to register still-valid pre-session JWTs. */
export function legacyAuthSessionId(token: string): string {
  return `legacy_${createHash("sha256").update(token).digest("base64url")}`;
}

export function isAuthSessionActive(
  session: AuthSessionSnapshot,
  actor: AuthSessionActor,
  now = new Date(),
): boolean {
  if (session.revokedAt || session.expiresAt.getTime() <= now.getTime()) {
    return false;
  }

  return actor.role === "SUPER_ADMIN"
    ? session.userId === actor.id && session.technicianId === null
    : actor.role === "TECHNICIAN" &&
        session.technicianId === actor.id &&
        session.userId === null;
}
