/**
 * Quotation reminder / notification settings stored in
 * QuotationSettings.notificationSettings (JSON).
 */

export type QuotationNotificationSettings = {
  /** Notify N days after quote create */
  followUpEnabled: boolean;
  followUpDaysAfterCreate: number;
  /** Notify N days before validUntil */
  validityEndingEnabled: boolean;
  validityEndingDaysBefore: number;
};

export const DEFAULT_QUOTATION_NOTIFICATION_SETTINGS: QuotationNotificationSettings =
  {
    followUpEnabled: true,
    followUpDaysAfterCreate: 2,
    validityEndingEnabled: true,
    validityEndingDaysBefore: 2,
  };

function clampDays(value: unknown, fallback: number): number {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(365, Math.max(1, Math.trunc(n)));
}

export function normalizeQuotationNotificationSettings(
  raw: unknown,
): QuotationNotificationSettings {
  const src =
    raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const defaults = DEFAULT_QUOTATION_NOTIFICATION_SETTINGS;
  return {
    followUpEnabled:
      src.followUpEnabled === undefined
        ? defaults.followUpEnabled
        : Boolean(src.followUpEnabled),
    followUpDaysAfterCreate: clampDays(
      src.followUpDaysAfterCreate,
      defaults.followUpDaysAfterCreate,
    ),
    validityEndingEnabled:
      src.validityEndingEnabled === undefined
        ? defaults.validityEndingEnabled
        : Boolean(src.validityEndingEnabled),
    validityEndingDaysBefore: clampDays(
      src.validityEndingDaysBefore,
      defaults.validityEndingDaysBefore,
    ),
  };
}
