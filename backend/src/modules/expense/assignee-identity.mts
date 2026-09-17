type EmailIdentity = { email?: string | null };

export function normalizeIdentityEmail(email?: string | null): string | null {
  const normalized = email?.trim().toLowerCase();
  return normalized || null;
}

/** Prefer the admin login when the same person also has a technician login. */
export function excludeTechniciansWithAdminIdentity<T extends EmailIdentity>(
  admins: EmailIdentity[],
  technicians: T[],
): T[] {
  const adminEmails = new Set(
    admins
      .map((row) => normalizeIdentityEmail(row.email))
      .filter((email): email is string => Boolean(email)),
  );

  return technicians.filter((row) => {
    const email = normalizeIdentityEmail(row.email);
    return !email || !adminEmails.has(email);
  });
}
