import cron from "node-cron";
import { prisma } from "@/lib/prisma.mts";
import { NotificationType } from "@prisma/client.ts";

const TECH_HOURS = 4;
const ADMIN_HOURS = 24;
const LOCK_KEY = 111_222_333n;

function hoursElapsed(from: Date): number {
  return (Date.now() - from.getTime()) / 3_600_000;
}

async function run(): Promise<void> {
  const [{ acquired }] = await prisma.$queryRaw<[{ acquired: boolean }]>`
    SELECT pg_try_advisory_lock(${LOCK_KEY}::bigint) AS acquired
  `;
  if (!acquired) return;

  try {
    const tickets = await prisma.ticket.findMany({
      where: { status: { not: "DONE" } },
      select: {
        id: true,
        ticketNo: true,
        issueBrief: true,
        createdAt: true,
        technicianId: true,
      },
    });

    if (!tickets.length) return;

    const ticketIds = tickets.map((t) => t.id);

    const [sentTechIds, sentAdminIds, adminIds] = await Promise.all([
      prisma.techNotification
        .findMany({
          where: {
            entityId: { in: ticketIds },
            type: NotificationType.TICKET_CREATED,
          },
          select: { entityId: true },
        })
        .then((r) => new Set(r.map((x) => x.entityId))),

      prisma.notification
        .findMany({
          where: {
            entityId: { in: ticketIds },
            type: NotificationType.TICKET_ESCALATION,
          },
          select: { entityId: true },
        })
        .then((r) => new Set(r.map((x) => x.entityId))),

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

      if (
        age >= TECH_HOURS &&
        ticket.technicianId &&
        !sentTechIds.has(ticket.id)
      ) {
        techNotifData.push({
          type: NotificationType.TICKET_CREATED,
          title: `Open Ticket Reminder — ${ticket.ticketNo}`,
          body: `Ticket ${ticket.ticketNo} (${ticket.issueBrief}) has been open for ${Math.floor(age)}h. Please update the status.`,
          recipientId: ticket.technicianId,
          entityType: "Ticket",
          entityId: ticket.id,
        });
      }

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
