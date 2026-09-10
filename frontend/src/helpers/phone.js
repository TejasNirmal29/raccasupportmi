/**
 * Shared contact-phone helpers for CRM leads (international, E.164-friendly).
 */

export function phoneDigits(raw) {
  return String(raw ?? "").replace(/\D/g, "");
}

/** Keep leading + when present; strip other formatting. */
export function normalizeContactPhone(raw) {
  const trimmed = String(raw ?? "").trim();
  if (!trimmed) return "";
  const hasPlus = trimmed.startsWith("+");
  const digits = phoneDigits(trimmed);
  if (!digits) return "";
  return hasPlus ? `+${digits}` : digits;
}

/** ITU E.164: 7–15 digits. */
export function isValidContactPhone(raw) {
  const digits = phoneDigits(raw);
  return digits.length >= 7 && digits.length <= 15;
}

/** Ant Design Form rule for required international phone. */
export function contactPhoneRules(required = true) {
  const rules = [];
  if (required) {
    rules.push({ required: true, message: "Phone is required" });
  }
  rules.push({
    validator: async (_, value) => {
      if (value == null || String(value).trim() === "") {
        if (required) return Promise.reject(new Error("Phone is required"));
        return Promise.resolve();
      }
      if (!isValidContactPhone(value)) {
        return Promise.reject(
          new Error("Enter a valid phone number (7–15 digits, any country)"),
        );
      }
      return Promise.resolve();
    },
  });
  return rules;
}
