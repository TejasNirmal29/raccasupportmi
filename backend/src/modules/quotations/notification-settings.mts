/**
 * Quotation reminder / notification settings stored in
 * QuotationSettings.notificationSettings (JSON).
 */

export type QuotationNotificationSettings = {
  /** Notify N days after quote completion */
  followUpEnabled: boolean;
  /** @deprecated use followUpDaysAfterComplete */
  followUpDaysAfterCreate: number;
  followUpDaysAfterComplete: number;
  /** Notify N days before validUntil */
  validityEndingEnabled: boolean;
  validityEndingDaysBefore: number;
};

export const DEFAULT_QUOTATION_NOTIFICATION_SETTINGS: QuotationNotificationSettings =
  {
    followUpEnabled: true,
    followUpDaysAfterCreate: 2,
    followUpDaysAfterComplete: 2,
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
  const daysAfterComplete = clampDays(
    src.followUpDaysAfterComplete ?? src.followUpDaysAfterCreate,
    defaults.followUpDaysAfterComplete,
  );
  return {
    followUpEnabled:
      src.followUpEnabled === undefined
        ? defaults.followUpEnabled
        : Boolean(src.followUpEnabled),
    followUpDaysAfterCreate: daysAfterComplete,
    followUpDaysAfterComplete: daysAfterComplete,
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
