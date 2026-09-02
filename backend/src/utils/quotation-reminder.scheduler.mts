import cron from "node-cron";
import { prisma } from "@/lib/prisma.mts";
import {
  NotificationType,
  QuotationStatus,
} from "@prisma/client.ts";
import {
  addUtcDays,
  startOfUtcDay,
} from "@/modules/quotations/quotation-validity.mts";
import { normalizeQuotationNotificationSettings } from "@/modules/quotations/notification-settings.mts";
import quotationSettingsService from "@/modules/quotations/settings.service.mts";
import { followUpFingerprint } from "@/modules/quotations/follow-up-schedule.mts";

const LOCK_KEY = 333_444_555n;

/** Follow-up: completed or accepted quotes still in the pipeline. */
const FOLLOW_UP_STATUSES: QuotationStatus[] = [
  QuotationStatus.SENT,
  QuotationStatus.ACCEPTED,
];

/** Validity ending: only quotes that are "live" for the customer. */
const VALIDITY_ENDING_STATUSES: QuotationStatus[] = [
  QuotationStatus.SENT,
  QuotationStatus.ACCEPTED,
];

type QuoteRow = {
  id: string;
  quoteNo: string;
  validUntil: Date;
  nextFollowUpAt: Date | null;
  salespersonUserId: string | null;
  createdByUserId: string | null;
  createdByTechId: string | null;
  customer: { companyName: string } | null;
};

const quoteSelect = {
  id: true,
  quoteNo: true,
  validUntil: true,
  nextFollowUpAt: true,
  salespersonUserId: true,
  createdByUserId: true,
  createdByTechId: true,
  customer: { select: { companyName: true } },
} as const;

let task: cron.ScheduledTask | null = null;

function formatDay(d: Date): string {
  return startOfUtcDay(d).toISOString().slice(0, 10);
}

/** Marker embedded in validity reminder bodies for expiry-date dedupe. */
function validityFingerprint(validUntil: Date): string {
  return `validUntil:${formatDay(validUntil)}`;
}

function recipientUserIds(q: QuoteRow): string[] {
  const ids = new Set<string>();
  if (q.salespersonUserId) ids.add(q.salespersonUserId);
  if (q.createdByUserId) ids.add(q.createdByUserId);
  return [...ids];
}

async function alreadyNotifiedFollowUp(
  entityIds: string[],
): Promise<Set<string>> {
  if (entityIds.length === 0) return new Set();
  const type = NotificationType.QUOTATION_FOLLOW_UP;
  const [userRows, techRows] = await Promise.all([
    prisma.notification.findMany({
      where: { entityId: { in: entityIds }, type, entityType: "Quotation" },
      select: { entityId: true, recipientId: true, body: true },
    }),
    prisma.techNotification.findMany({
      where: { entityId: { in: entityIds }, type, entityType: "Quotation" },
      select: { entityId: true, recipientId: true, body: true },
    }),
  ]);
  const keys = new Set<string>();
  for (const r of [...userRows, ...techRows]) {
    const match = /followUpAt:(\d{4}-\d{2}-\d{2})/.exec(r.body ?? "");
    const day = match?.[1] ?? "";
    keys.add(`${r.entityId}|${r.recipientId}|${day}`);
  }
  return keys;
}

/**
 * Validity reminders are keyed by quote + recipient + expiry day so extending
 * validUntil can trigger a new alert for the new date.
 */
async function alreadyNotifiedValidityEnding(
  entityIds: string[],
): Promise<Set<string>> {
  if (entityIds.length === 0) return new Set();
  const type = NotificationType.QUOTATION_VALIDITY_ENDING;
  const [userRows, techRows] = await Promise.all([
    prisma.notification.findMany({
      where: { entityId: { in: entityIds }, type, entityType: "Quotation" },
      select: { entityId: true, recipientId: true, body: true },
    }),
    prisma.techNotification.findMany({
      where: { entityId: { in: entityIds }, type, entityType: "Quotation" },
      select: { entityId: true, recipientId: true, body: true },
    }),
  ]);
  const keys = new Set<string>();
  for (const r of [...userRows, ...techRows]) {
    const match = /validUntil:(\d{4}-\d{2}-\d{2})/.exec(r.body ?? "");
    const day = match?.[1] ?? "";
    keys.add(`${r.entityId}|${r.recipientId}|${day}`);
  }
  return keys;
}

async function notifyQuote(
  q: QuoteRow,
  type: NotificationType,
  title: string,
  body: string,
  sentKeys: Set<string>,
  keyForRecipient: (recipientId: string) => string,
): Promise<number> {
  let created = 0;
  const userIds = recipientUserIds(q);
  const userRows = userIds
    .filter((recipientId) => !sentKeys.has(keyForRecipient(recipientId)))
    .map((recipientId) => ({
      type,
      title,
      body,
      recipientId,
      entityType: "Quotation",
      entityId: q.id,
    }));

  if (userRows.length) {
    await prisma.notification.createMany({ data: userRows });
    for (const row of userRows) {
      sentKeys.add(keyForRecipient(row.recipientId));
    }
    created += userRows.length;
  }

  if (q.createdByTechId && !sentKeys.has(keyForRecipient(q.createdByTechId))) {
    await prisma.techNotification.create({
      data: {
        type,
        title,
        body,
        recipientId: q.createdByTechId,
        entityType: "Quotation",
        entityId: q.id,
      },
    });
    sentKeys.add(keyForRecipient(q.createdByTechId));
    created += 1;
  }

  return created;
}

async function runQuotationReminders(asOf: Date = new Date()): Promise<number> {
  const [{ acquired }] = await prisma.$queryRaw<[{ acquired: boolean }]>`
    SELECT pg_try_advisory_lock(${LOCK_KEY}::bigint) AS acquired
  `;
  if (!acquired) return 0;

  let created = 0;
  try {
    const settings = await quotationSettingsService.getOrCreate();
    const notif = normalizeQuotationNotificationSettings(
      settings.notificationSettings,
    );

    if (!notif.followUpEnabled && !notif.validityEndingEnabled) {
      return 0;
    }

    const today = startOfUtcDay(asOf);
    const validityDays = notif.validityEndingDaysBefore;
    const validityTarget = addUtcDays(today, validityDays);

    const [followUps, endingSoon] = await Promise.all([
      notif.followUpEnabled
        ? prisma.quotation.findMany({
            where: {
              isDeleted: false,
              closeReason: null,
              status: { in: FOLLOW_UP_STATUSES },
              nextFollowUpAt: { lte: today },
            },
            select: quoteSelect,
          })
        : Promise.resolve([]),
      notif.validityEndingEnabled
        ? prisma.quotation.findMany({
            where: {
              isDeleted: false,
              status: { in: VALIDITY_ENDING_STATUSES },
              validUntil: validityTarget,
            },
            select: quoteSelect,
          })
        : Promise.resolve([]),
    ]);

    const followIds = followUps.map((q) => q.id);
    const endingIds = endingSoon.map((q) => q.id);

    const [followSent, endingSent] = await Promise.all([
      alreadyNotifiedFollowUp(followIds),
      alreadyNotifiedValidityEnding(endingIds),
    ]);

    for (const q of followUps as QuoteRow[]) {
      if (!q.nextFollowUpAt) continue;
      const company = q.customer?.companyName?.trim() || "customer";
      const followDay = formatDay(q.nextFollowUpAt);
      const fp = followUpFingerprint(q.nextFollowUpAt);
      created += await notifyQuote(
        q,
        NotificationType.QUOTATION_FOLLOW_UP,
        `Follow up on ${q.quoteNo}`,
        `${q.quoteNo} for ${company} is due for follow-up on ${followDay}. Reschedule or close the quote. [${fp}]`,
        followSent,
        (recipientId) => `${q.id}|${recipientId}|${followDay}`,
      );
    }

    for (const q of endingSoon as QuoteRow[]) {
      const company = q.customer?.companyName?.trim() || "customer";
      const dayLabel = validityDays === 1 ? "1 day" : `${validityDays} days`;
      const until = formatDay(q.validUntil);
      const fp = validityFingerprint(q.validUntil);
      created += await notifyQuote(
        q,
        NotificationType.QUOTATION_VALIDITY_ENDING,
        `${q.quoteNo} expires in ${dayLabel}`,
        `${q.quoteNo} for ${company} is valid until ${until}. Follow up before it expires. [${fp}]`,
        endingSent,
        (recipientId) => `${q.id}|${recipientId}|${until}`,
      );
    }

    return created;
  } finally {
    await prisma.$queryRaw`SELECT pg_advisory_unlock(${LOCK_KEY}::bigint)`;
  }
}

/** Daily at 01:15 — quote follow-up / validity reminders (intervals from settings) */
export function startQuotationReminderScheduler(): void {
  if (task) return;
  task = cron.schedule("15 1 * * *", async () => {
    try {
      const count = await runQuotationReminders();
      if (count > 0) {
        console.log(
          `[scheduler] Created ${count} quotation reminder notification(s)`,
        );
      }
    } catch (err) {
      console.error("[scheduler] Quotation reminders failed:", err);
    }
  });
}

export function stopQuotationReminderScheduler(): void {
  task?.stop();
  task = null;
}

/** Exported for tests / manual runs */
export { runQuotationReminders };
