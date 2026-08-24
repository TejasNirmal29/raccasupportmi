import { AppError } from "@/middlewares/error.middleware.mts";
import type { JWTPayload } from "@/lib/jwt.mts";
import { ActorType } from "@prisma/client.ts";
import type { BankDetailRow } from "./export-dataBuilders.mts";

export type BankAccount = {
  bankName: string;
  bankAccountName: string;
  bankAccount: string;
  ifsc: string;
  bankBranch: string;
  swift: string;
};

export type FromSignOff = {
  fromName: string | null;
  fromTitle: string | null;
  fromPhone: string | null;
  fromEmail: string | null;
};

function trimOrEmpty(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function settingText(settings: Record<string, unknown>, key: string): string {
  return trimOrEmpty(settings[key]);
}

function normalizeBankAccount(raw: unknown): BankAccount | null {
  if (!raw || typeof raw !== "object") return null;
  const row = raw as Record<string, unknown>;
  const account: BankAccount = {
    bankName: trimOrEmpty(row.bankName),
    bankAccountName: trimOrEmpty(row.bankAccountName),
    bankAccount: trimOrEmpty(row.bankAccount),
    ifsc: trimOrEmpty(row.ifsc),
    bankBranch: trimOrEmpty(row.bankBranch),
    swift: trimOrEmpty(row.swift),
  };
  const hasAny = Object.values(account).some(Boolean);
  return hasAny ? account : null;
}

export function bankAccountFromLegacyScalars(
  settings: Record<string, unknown>,
): BankAccount | null {
  return normalizeBankAccount({
    bankName: settingText(settings, "bankName"),
    bankAccountName: settingText(settings, "bankAccountName"),
    bankAccount: settingText(settings, "bankAccount"),
    ifsc: settingText(settings, "ifsc"),
    bankBranch: settingText(settings, "bankBranch"),
    swift: settingText(settings, "swift"),
  });
}

/** Resolve 1–2 bank accounts. Prefer bankAccounts JSON; fall back to legacy scalars. */
export function resolveBankAccounts(
  settings: Record<string, unknown>,
): BankAccount[] {
  const raw = settings.bankAccounts;
  const fromJson: BankAccount[] = [];
  if (Array.isArray(raw)) {
    for (const item of raw.slice(0, 2)) {
      const normalized = normalizeBankAccount(item);
      if (normalized) fromJson.push(normalized);
    }
  }
  if (fromJson.length > 0) return fromJson;

  const legacy = bankAccountFromLegacyScalars(settings);
  return legacy ? [legacy] : [];
}

export function buildBankDetailRowsForAccount(
  account: BankAccount,
): BankDetailRow[] {
  const rows: BankDetailRow[] = [];
  if (account.bankName) rows.push({ label: "Bank Name", value: account.bankName });
  if (account.bankAccount) rows.push({ label: "A/c No.", value: account.bankAccount });
  if (account.ifsc) rows.push({ label: "IFSC Code", value: account.ifsc });
  if (account.bankBranch) rows.push({ label: "Branch", value: account.bankBranch });
  if (account.bankAccountName) {
    rows.push({ label: "A/c Name", value: account.bankAccountName });
  }
  return rows;
}

/** Mirror bank[0] into legacy scalar columns for older code paths. */
export function legacyScalarsFromBankAccounts(
  accounts: BankAccount[],
): Record<string, string | null> {
  const first = accounts[0];
  if (!first) {
    return {
      bankName: null,
      bankAccountName: null,
      bankAccount: null,
      ifsc: null,
      bankBranch: null,
      swift: null,
    };
  }
  return {
    bankName: first.bankName || null,
    bankAccountName: first.bankAccountName || null,
    bankAccount: first.bankAccount || null,
    ifsc: first.ifsc || null,
    bankBranch: first.bankBranch || null,
    swift: first.swift || null,
  };
}

export function normalizeBankAccountsInput(
  input: unknown,
): BankAccount[] {
  if (!Array.isArray(input)) return [];
  const out: BankAccount[] = [];
  for (const item of input.slice(0, 2)) {
    const normalized = normalizeBankAccount(item);
    if (normalized) out.push(normalized);
  }
  return out;
}

type FromInput = {
  fromName?: string | null;
  fromTitle?: string | null;
  fromPhone?: string | null;
  fromEmail?: string | null;
};

/**
 * Resolve closing From sign-off.
 * Admin & technician: fill blanks from profile (name/phone/email/optional designation).
 * Technicians default designation to "Technician" when profile has none.
 * All four fields must be present after merge.
 */
export function resolveFromSignOff(options: {
  actor: JWTPayload;
  actorType: ActorType;
  body: FromInput;
  /** Phone/email/designation from User or Technician profile. */
  profileContact?: {
    phone?: string | null;
    email?: string | null;
    designation?: string | null;
  };
  existing?: FromSignOff | null;
}): FromSignOff {
  const { actor, actorType, body, profileContact, existing } = options;
  const submitted: FromSignOff = {
    fromName: body.fromName?.trim() || existing?.fromName || null,
    fromTitle: body.fromTitle?.trim() || existing?.fromTitle || null,
    fromPhone: body.fromPhone?.trim() || existing?.fromPhone || null,
    fromEmail: body.fromEmail?.trim() || existing?.fromEmail || null,
  };

  const isTech = actorType === ActorType.TECHNICIAN;
  const filled: FromSignOff = {
    fromName: submitted.fromName || actor.name?.trim() || null,
    fromTitle:
      submitted.fromTitle ||
      profileContact?.designation?.trim() ||
      (isTech ? "Technician" : null),
    fromPhone:
      submitted.fromPhone || profileContact?.phone?.trim() || null,
    fromEmail:
      submitted.fromEmail || profileContact?.email?.trim() || null,
  };

  if (isTech) {
    if (
      !filled.fromName ||
      !filled.fromTitle ||
      !filled.fromPhone ||
      !filled.fromEmail
    ) {
      throw new AppError(
        "From sign-off requires name, designation, phone, and email. Update your profile or enter them on the form.",
        400,
      );
    }
  }

  return filled;
}

export function hasFromSignOff(signOff: FromSignOff | null | undefined): boolean {
  if (!signOff) return false;
  return Boolean(
    signOff.fromName ||
      signOff.fromTitle ||
      signOff.fromPhone ||
      signOff.fromEmail,
  );
}
