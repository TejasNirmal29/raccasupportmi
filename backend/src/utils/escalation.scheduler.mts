// src/cron/escalation.cron.mts

import cron from "node-cron";
import { prisma } from "@/lib/prisma.mts";
import { NotificationType } from "@prisma/client.ts";

const TECH_HOURS = 4; // notify technician after 4h
const ADMIN_HOURS = 24; // notify super-admins after 24h
const LOCK_KEY = 111_222_333n;

// ─── helpers ──────────────────────────────────────────────────────────────────

function hoursElapsed(from: Date): number {
  return (Date.now() - from.getTime()) / 3_600_000;
}

// ─── main ─────────────────────────────────────────────────────────────────────

async function run(): Promise<void> {
  const [{ acquired }] = await prisma.$queryRaw<[{ acquired: boolean }]>`
    SELECT pg_try_advisory_lock(${LOCK_KEY}::bigint) AS acquired
  `;
  if (!acquired) return;

  try {
    // Open tickets only (PENDING or PARTIAL_DONE), not DONE
    const tickets = await prisma.ticket.findMany({
      where: { status: { not: "DONE" } },
      select: {
        id: true,
        ticketNo: true,
        issueBrief: true,
        createdAt: true,
        technicianId: true,
        // which notifications already sent for this ticket
        // We track via Notification/TechNotification entityId = ticket.id
      },
    });

    if (!tickets.length) return;

    // Fetch already-sent notification entityIds to avoid duplicates
    const ticketIds = tickets.map((t) => t.id);

    const [sentTechIds, sentAdminIds, adminIds] = await Promise.all([
      // Tech notifications already sent (type=TICKET_CREATED used as "4h alert")
      prisma.techNotification
        .findMany({
          where: {
            entityId: { in: ticketIds },
            type: NotificationType.TICKET_CREATED, // reused as 4h escalation signal
          },
          select: { entityId: true },
        })
        .then((r) => new Set(r.map((x) => x.entityId))),

      // Admin escalation notifications already sent
      prisma.notification
        .findMany({
          where: {
            entityId: { in: ticketIds },
            type: NotificationType.TICKET_ESCALATION,
          },
          select: { entityId: true },
        })
        .then((r) => new Set(r.map((x) => x.entityId))),

      // All active super-admins
      prisma.user
        .findMany({
          where: { role: "SUPER_ADMIN", isActive: true },
          select: { id: true },
        })
        .then((r) => r.map((u) => u.id)),
    ]);

    const techNotifData: {
      type: NotificationType;
      title: string;
      body: string;
      recipientId: string;
      entityType: string;
      entityId: string;
    }[] = [];

    const adminNotifData: typeof techNotifData = [];

    for (const ticket of tickets) {
      const age = hoursElapsed(ticket.createdAt);

      // 4h — notify assigned technician (once)
      if (
        age >= TECH_HOURS &&
        ticket.technicianId &&
        !sentTechIds.has(ticket.id)
      ) {
        techNotifData.push({
          type: NotificationType.TICKET_CREATED, // sentinel for "4h alert"
          title: `Open Ticket Reminder — ${ticket.ticketNo}`,
          body: `Ticket ${ticket.ticketNo} (${ticket.issueBrief}) has been open for ${Math.floor(age)}h. Please update the status.`,
          recipientId: ticket.technicianId,
          entityType: "Ticket",
          entityId: ticket.id,
        });
      }

      // 24h — notify all super-admins (once)
      if (age >= ADMIN_HOURS && !sentAdminIds.has(ticket.id)) {
        for (const adminId of adminIds) {
          adminNotifData.push({
            type: NotificationType.TICKET_ESCALATION,
            title: `Escalation — ${ticket.ticketNo}`,
            body: `Ticket ${ticket.ticketNo} (${ticket.issueBrief}) has been open for ${Math.floor(age)}h and needs attention.`,
            recipientId: adminId,
            entityType: "Ticket",
            entityId: ticket.id,
          });
        }
      }
    }

    await prisma.$transaction([
      ...(techNotifData.length
        ? [
            prisma.techNotification.createMany({
              data: techNotifData,
              skipDuplicates: true,
            }),
          ]
        : []),
      ...(adminNotifData.length
        ? [
            prisma.notification.createMany({
              data: adminNotifData,
              skipDuplicates: true,
            }),
          ]
        : []),
    ]);

    if (techNotifData.length || adminNotifData.length) {
      console.log(
        `[Escalation] Sent ${techNotifData.length} tech + ${adminNotifData.length} admin notifications.`,
      );
    }
  } finally {
    await prisma.$queryRaw`SELECT pg_advisory_unlock(${LOCK_KEY}::bigint)`;
  }
}

// ─── scheduler ────────────────────────────────────────────────────────────────

let task: cron.ScheduledTask | null = null;

export function startEscalationScheduler(): void {
  if (task) return;
  task = cron.schedule("5,35 * * * *", async () => {
    try {
      await run();
    } catch (err: any) {
      console.error("[Escalation] Error:", err.message);
    }
  });
  console.log("[Escalation] Scheduler started.");
}

export function stopEscalationScheduler(): void {
  task?.stop();
  task = null;
}
