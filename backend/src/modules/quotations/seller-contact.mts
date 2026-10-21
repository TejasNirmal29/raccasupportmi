type SellerContactSettings = Record<string, unknown>;
type QuotationSignOffContact = {
  email?: string | null;
  phone?: string | null;
};

function settingText(settings: SellerContactSettings, key: string): string {
  const value = settings[key];
  return typeof value === "string" ? value.trim() : "";
}

/** Prefer the contact saved with the quotation; fall back for legacy records. */
export function resolveQuotationSellerContact(
  settings: SellerContactSettings,
  signOff?: QuotationSignOffContact,
): { email: string; phone: string } {
  return {
    email: signOff?.email?.trim() || settingText(settings, "email"),
    phone: signOff?.phone?.trim() || settingText(settings, "phone"),
  };
}
