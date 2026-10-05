import jwt from "jsonwebtoken";
import type { SignOptions } from "jsonwebtoken";
import { Role, SuperAdminLevel } from "@prisma/client.ts";

const { TokenExpiredError, JsonWebTokenError, NotBeforeError } = jwt;

// ─── Typed errors ─────────────────────────────────────────────────────────────
export class TokenExpiredAuthError extends Error {
  constructor() {
    super("Token has expired");
    this.name = "TokenExpiredAuthError";
  }
}

export class TokenInvalidAuthError extends Error {
  constructor(reason?: string) {
    super(reason ?? "Token is invalid");
    this.name = "TokenInvalidAuthError";
  }
}

// ─── Payload ──────────────────────────────────────────────────────────────────
export interface JWTPayload {
  id: string;
  name: string;
  role: Role;
  isSystemAdmin: boolean;
  superAdminLevel: SuperAdminLevel | null;
  tokenVersion: number;
  /** Random server-backed session identifier; absent only on older tokens. */
  sid?: string;
  /** Added by jsonwebtoken when the access token is signed. */
  exp?: number;
}

export interface PasswordResetTokenPayload {
  sub: string;
  email: string;
  type: "password_reset";
  actorType: "USER" | "TECHNICIAN"; // ← add this
}

export interface MfaChallengeTokenPayload {
  sub: string;
  type: "mfa_challenge";
  actorType: "USER" | "TECHNICIAN";
  intent: "login" | "clock_in";
  /** Snapshot of tokenVersion at password check — reject if rotated mid-challenge */
  tokenVersion: number;
}

// ─── Config (resolved once at module load) ────────────────────────────────────
function resolveConfig(): { secret: string; expiresIn: string } {
  const secret = process.env.JWT_SECRET;
  if (!secret) throw new Error("JWT_SECRET is not defined.");

  const expiresIn = process.env.JWT_EXPIRATION ?? "8h";
  if (!/^\d+$/.test(expiresIn) && !/^\d+\s*(s|m|h|d|w|y)$/.test(expiresIn)) {
    throw new Error(
      `JWT_EXPIRATION value "${expiresIn}" is not a valid duration.`,
    );
  }

  return { secret, expiresIn };
}

function resolvePasswordResetConfig(): { secret: string; expiresIn: string } {
  const dedicated = process.env.PASSWORD_RESET_SECRET?.trim();
  const isProdLike =
    process.env.NODE_ENV === "production" ||
    process.env.APP_ENV === "production";

  if (!dedicated) {
    if (isProdLike) {
      throw new Error(
        "PASSWORD_RESET_SECRET must be set (do not reuse JWT_SECRET)",
      );
    }
  }

  const secret = dedicated || process.env.JWT_SECRET;
  if (!secret) {
    throw new Error("PASSWORD_RESET_SECRET or JWT_SECRET is not defined.");
  }
  if (!dedicated && process.env.JWT_SECRET) {
    console.warn(
      "[jwt] PASSWORD_RESET_SECRET unset — falling back to JWT_SECRET (dev only)",
    );
  }

  const expiresIn = process.env.PASSWORD_RESET_EXPIRATION ?? "15m";
  if (!/^\d+$/.test(expiresIn) && !/^\d+\s*(s|m|h|d|w|y)$/.test(expiresIn)) {
    throw new Error(
      `PASSWORD_RESET_EXPIRATION value "${expiresIn}" is not a valid duration.`,
    );
  }

  return { secret, expiresIn };
}

function resolveMfaChallengeConfig(): { secret: string; expiresIn: string } {
  const dedicated = process.env.MFA_CHALLENGE_SECRET?.trim();
  const isProdLike =
    process.env.NODE_ENV === "production" ||
    process.env.APP_ENV === "production";

  if (!dedicated) {
    if (isProdLike) {
      throw new Error(
        "MFA_CHALLENGE_SECRET must be set (do not reuse JWT_SECRET)",
      );
    }
  }

  const secret =
    dedicated ||
    process.env.PASSWORD_RESET_SECRET?.trim() ||
    process.env.JWT_SECRET;
  if (!secret) {
    throw new Error("MFA_CHALLENGE_SECRET or JWT_SECRET is not defined.");
  }
  if (!dedicated) {
    console.warn(
      "[jwt] MFA_CHALLENGE_SECRET unset — falling back (dev only)",
    );
  }

  const expiresIn = process.env.MFA_CHALLENGE_EXPIRATION ?? "5m";
  if (!/^\d+$/.test(expiresIn) && !/^\d+\s*(s|m|h|d|w|y)$/.test(expiresIn)) {
    throw new Error(
      `MFA_CHALLENGE_EXPIRATION value "${expiresIn}" is not a valid duration.`,
    );
  }
  return { secret, expiresIn };
}

const config = resolveConfig();
const passwordResetConfig = resolvePasswordResetConfig();
const mfaChallengeConfig = resolveMfaChallengeConfig();

const BASE_OPTIONS: SignOptions = {
  expiresIn: config.expiresIn as SignOptions["expiresIn"],
};

// ─── Service ──────────────────────────────────────────────────────────────────
class JWTService {
  public static sign(payload: JWTPayload): string {
    return jwt.sign(payload as object, config.secret, BASE_OPTIONS);
  }

  public static verify(token: string): JWTPayload {
    try {
      return jwt.verify(token, config.secret) as JWTPayload;
    } catch (err) {
      if (err instanceof TokenExpiredError) throw new TokenExpiredAuthError();
      if (err instanceof NotBeforeError)
        throw new TokenInvalidAuthError("Token not yet valid");
      if (err instanceof JsonWebTokenError)
        throw new TokenInvalidAuthError(
          (err as InstanceType<typeof JsonWebTokenError>).message,
        );
      throw err;
    }
  }

  public static signPasswordResetToken(payload: {
    userId: string;
    email: string;
    actorType: "USER" | "TECHNICIAN"; // ← add this
  }): string {
    return jwt.sign(
      {
        sub: payload.userId,
        email: payload.email,
        type: "password_reset",
        actorType: payload.actorType, // ← embed it
      } satisfies PasswordResetTokenPayload,
      passwordResetConfig.secret,
      { expiresIn: passwordResetConfig.expiresIn as SignOptions["expiresIn"] },
    );
  }

  public static verifyPasswordResetToken(
    token: string,
  ): PasswordResetTokenPayload {
    try {
      const decoded = jwt.verify(
        token,
        passwordResetConfig.secret,
      ) as PasswordResetTokenPayload;

      if (decoded.type !== "password_reset") {
        throw new TokenInvalidAuthError("Invalid token type");
      }

      return decoded;
    } catch (err) {
      if (err instanceof TokenExpiredError) throw new TokenExpiredAuthError();
      if (err instanceof NotBeforeError)
        throw new TokenInvalidAuthError("Token not yet valid");
      if (err instanceof JsonWebTokenError) {
        throw new TokenInvalidAuthError(
          (err as InstanceType<typeof JsonWebTokenError>).message,
        );
      }
      throw err;
    }
  }

  public static signMfaChallengeToken(payload: {
    userId: string;
    actorType: "USER" | "TECHNICIAN";
    intent: "login" | "clock_in";
    tokenVersion: number;
  }): string {
    return jwt.sign(
      {
        sub: payload.userId,
        type: "mfa_challenge",
        actorType: payload.actorType,
        intent: payload.intent,
        tokenVersion: payload.tokenVersion,
      } satisfies MfaChallengeTokenPayload,
      mfaChallengeConfig.secret,
      {
        expiresIn: mfaChallengeConfig.expiresIn as SignOptions["expiresIn"],
      },
    );
  }

  public static verifyMfaChallengeToken(
    token: string,
  ): MfaChallengeTokenPayload {
    try {
      const decoded = jwt.verify(
        token,
        mfaChallengeConfig.secret,
      ) as MfaChallengeTokenPayload;

      if (decoded.type !== "mfa_challenge") {
        throw new TokenInvalidAuthError("Invalid token type");
      }
      if (
        decoded.actorType !== "USER" &&
        decoded.actorType !== "TECHNICIAN"
      ) {
        throw new TokenInvalidAuthError("Invalid MFA actor");
      }
      if (decoded.intent !== "login" && decoded.intent !== "clock_in") {
        throw new TokenInvalidAuthError("Invalid MFA intent");
      }

      return decoded;
    } catch (err) {
      if (err instanceof TokenExpiredError) throw new TokenExpiredAuthError();
      if (err instanceof NotBeforeError)
        throw new TokenInvalidAuthError("Token not yet valid");
      if (err instanceof JsonWebTokenError) {
        throw new TokenInvalidAuthError(
          (err as InstanceType<typeof JsonWebTokenError>).message,
        );
      }
      throw err;
    }
  }
}

export default JWTService;
