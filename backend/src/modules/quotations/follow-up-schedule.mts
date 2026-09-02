import { QuotationStatus } from "@prisma/client.ts";
import { addUtcDays, startOfUtcDay } from "./quotation-validity.mts";
import { normalizeQuotationNotificationSettings } from "./notification-settings.mts";
import quotationSettingsService from "./settings.service.mts";

/** Days after quote completion before the first follow-up reminder. */
export async function resolveFollowUpDaysAfterComplete(): Promise<number> {
  const settings = await quotationSettingsService.getOrCreate();
  const notif = normalizeQuotationNotificationSettings(
    settings.notificationSettings,
  );
  return notif.followUpDaysAfterComplete;
}

/** Calendar date N days after completion (UTC). */
export function computeNextFollowUpDate(
  completedAt: Date,
  daysAfterComplete: number,
): Date {
  return addUtcDays(startOfUtcDay(completedAt), daysAfterComplete);
}

export function followUpFingerprint(nextFollowUpAt: Date): string {
  return `followUpAt:${startOfUtcDay(nextFollowUpAt).toISOString().slice(0, 10)}`;
}

/** Fields to set on first transition into SENT or ACCEPTED. */
export async function resolveCompletionFollowUpFields(
  existing: {
    status: QuotationStatus;
    sentAt: Date | null;
    completedAt: Date | null;
  },
  nextStatus: QuotationStatus,
): Promise<{
  sentAt?: Date;
  completedAt?: Date;
  nextFollowUpAt?: Date;
}> {
  const becomingCompleted =
    (nextStatus === QuotationStatus.SENT ||
      nextStatus === QuotationStatus.ACCEPTED) &&
    existing.status !== QuotationStatus.SENT &&
    existing.status !== QuotationStatus.ACCEPTED;
  if (!becomingCompleted) return {};

  const now = new Date();
  const days = await resolveFollowUpDaysAfterComplete();
  return {
    sentAt: existing.sentAt ?? now,
    completedAt: existing.completedAt ?? now,
    nextFollowUpAt: computeNextFollowUpDate(now, days),
  };
}
