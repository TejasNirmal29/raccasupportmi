import cron from "node-cron";
import { prisma } from "@/lib/prisma.mts";
import { NotificationType, Prisma } from "@prisma/client.ts";
import mailService from "@/utils/mailer.mts";

// ─── Constants ────────────────────────────────────────────────────────────────
const TECH_HOURS = 4;
const ADMIN_HOURS = 24;
const LOCK_KEY = 111_222_333n;
const HELPDESK_EMAIL = process.env.HELPDESK_EMAIL ?? "";
const REMINDER_SENTINEL = "[REMINDER_EMAIL_SENT]";

// ─── Types ────────────────────────────────────────────────────────────────────
type NotifRow = {
  type: NotificationType;
  title: string;
  body: string;
  recipientId: string;
  entityType: string;
  entityId: string;
};

// ─── Helpers ──────────────────────────────────────────────────────────────────
function hoursElapsed(from: Date): number {
  return Number(((Date.now() - from.getTime()) / 3_600_000).toFixed(2));
}

// ─── Core ─────────────────────────────────────────────────────────────────────
async function run(): Promise<void> {
  // Advisory lock — only one pod/process runs this at a time
  const [{ acquired }] = await prisma.$queryRaw<[{ acquired: boolean }]>`
    SELECT pg_try_advisory_lock(${LOCK_KEY}::bigint) AS acquired
  `;
  if (!acquired) return;

  try {
    // ── 1. Fetch all open tickets ──────────────────────────────────────────
    const tickets = await prisma.ticket.findMany({
      where: { status: { not: "DONE" } },
      select: {
        id: true,
        ticketNo: true,
        issueBrief: true,
        createdAt: true,
        technicianId: true,
        technician: {
          select: { id: true, fullName: true, email: true },
        },
        ticketAssignments: {
          select: {
            technicianId: true,
            userId: true,
            technician: {
              select: { id: true, fullName: true, email: true },
            },
            user: {
              select: { id: true, name: true, email: true },
            },
          },
        },
        customer: {
          select: { companyName: true },
        },
      },
    });

    if (!tickets.length) return;

    const ticketIds = tickets.map((t) => t.id);

    // ── 2. Load all dedup guards in parallel ──────────────────────────────
    const [sentTechNotifKeys, sentAdminAssigneeNotifKeys, sentReminderEmailIds, sentAdminIds, adminUsers] =
      await Promise.all([
        // Guard: in-app notification already sent to technician
        prisma.techNotification
          .findMany({
            where: {
              entityId: { in: ticketIds },
              type: NotificationType.TICKET_CREATED,
              title: { not: { startsWith: REMINDER_SENTINEL } },
            },
            select: { entityId: true, recipientId: true },
          })
          .then((r) => new Set(r.map((x) => `${x.entityId}|${x.recipientId}`))),

        // Guard: in-app reminder already sent to assigned Super Admin
        prisma.notification
          .findMany({
            where: {
              entityId: { in: ticketIds },
              type: NotificationType.TICKET_CREATED,
              title: { startsWith: "Open Ticket Reminder" },
            },
            select: { entityId: true, recipientId: true },
          })
          .then((r) => new Set(r.map((x) => `${x.entityId}|${x.recipientId}`))),

        // Guard: reminder email already sent (sentinel row exists)
        prisma.techNotification
          .findMany({
            where: {
              entityId: { in: ticketIds },
              type: NotificationType.TICKET_CREATED,
              title: { startsWith: REMINDER_SENTINEL },
            },
            select: { entityId: true },
          })
          .then((r) => new Set(r.map((x) => x.entityId))),

        // Guard: admin escalation notification already sent
        prisma.notification
          .findMany({
            where: {
              entityId: { in: ticketIds },
              type: NotificationType.TICKET_ESCALATION,
            },
            select: { entityId: true },
          })
          .then((r) => new Set(r.map((x) => x.entityId))),

        // Active super-admins
        prisma.user.findMany({
          where: { role: "SUPER_ADMIN", isActive: true },
          select: { id: true },
        }),
      ]);

    const adminIds = adminUsers.map((u) => u.id);

    // ── 3. Build notification rows + email task list ───────────────────────
    const techNotifData: NotifRow[] = [];
    const adminAssigneeNotifData: NotifRow[] = [];
    const adminNotifData: NotifRow[] = [];
    const emailSentinelRows: NotifRow[] = [];
    const emailTasks: Promise<void>[] = [];

    for (const ticket of tickets) {
      const age = hoursElapsed(ticket.createdAt);
      const assignedTechnicians = (
        ticket.ticketAssignments.length
          ? ticket.ticketAssignments
              .map((assignment) => assignment.technician)
              .filter(Boolean)
          : ticket.technician
            ? [ticket.technician]
            : []
      ).filter(
        (technician): technician is NonNullable<typeof technician> =>
          Boolean(technician),
      );

      const assignedSuperAdmins = ticket.ticketAssignments
        .map((assignment) => assignment.user)
        .filter(
          (user): user is NonNullable<typeof user> => Boolean(user),
        );

      const hasAssignees =
        assignedTechnicians.length > 0 || assignedSuperAdmins.length > 0;

      // 4h: in-app notification to technician
      if (age >= TECH_HOURS && assignedTechnicians.length) {
        for (const technician of assignedTechnicians) {
          const key = `${ticket.id}|${technician.id}`;
          if (sentTechNotifKeys.has(key)) continue;

          techNotifData.push({
            type: NotificationType.TICKET_CREATED,
            title: `Open Ticket Reminder — ${ticket.ticketNo}`,
            body: `Ticket ${ticket.ticketNo} (${ticket.issueBrief}) has been open for ${age}h. Please update the status.`,
            recipientId: technician.id,
            entityType: "Ticket",
            entityId: ticket.id,
          });
        }
      }

      // 4h: in-app notification to assigned Super Admin(s)
      if (age >= TECH_HOURS && assignedSuperAdmins.length) {
        for (const admin of assignedSuperAdmins) {
          const key = `${ticket.id}|${admin.id}`;
          if (sentAdminAssigneeNotifKeys.has(key)) continue;

          adminAssigneeNotifData.push({
            type: NotificationType.TICKET_CREATED,
            title: `Open Ticket Reminder — ${ticket.ticketNo}`,
            body: `Ticket ${ticket.ticketNo} (${ticket.issueBrief}) has been open for ${age}h. Please update the status.`,
            recipientId: admin.id,
            entityType: "Ticket",
            entityId: ticket.id,
          });
        }
      }

      // 4h: reminder email to assignees + helpdesk
      if (
        age >= TECH_HOURS &&
        hasAssignees &&
        !sentReminderEmailIds.has(ticket.id)
      ) {
        const assigneeNames = [
          ...assignedTechnicians.map((technician) => technician.fullName),
          ...assignedSuperAdmins.map((admin) => admin.name),
        ];
        const recipients = Array.from(
          new Set([
            ...assignedTechnicians.map((technician) => technician.email),
            ...assignedSuperAdmins.map((admin) => admin.email),
            HELPDESK_EMAIL,
          ]),
        ).filter((email) => Boolean(email?.trim()));

        if (recipients.length === 0) {
          continue;
        }

        // Raw promise — NO .catch() so Promise.allSettled sees real failures
        emailTasks.push(
          mailService.sendTechnicianReminder(recipients, {
            ticketNo: ticket.ticketNo,
            issueBrief: ticket.issueBrief,
            companyName: ticket.customer?.companyName ?? "—",
            technicianName: assigneeNames.join(", "),
            hoursElapsed: age,
          }),
        );

        // Sentinel committed to DB before email fires —
        // if process crashes after commit, duplicate send is prevented on next tick
        emailSentinelRows.push({
          type: NotificationType.TICKET_CREATED,
          title: `${REMINDER_SENTINEL} ${ticket.ticketNo}`,
          body: `Ticket ${ticket.ticketNo} (${ticket.issueBrief}) has been open for ${age} hours.`,
          recipientId:
            assignedTechnicians[0]?.id ?? assignedSuperAdmins[0]?.id ?? "",
          entityType: "Ticket",
          entityId: ticket.id,
        });
      }

      // 24h: escalation in-app notification to all admins
      if (age >= ADMIN_HOURS && !sentAdminIds.has(ticket.id)) {
        for (const adminId of adminIds) {
          adminNotifData.push({
            type: NotificationType.TICKET_ESCALATION,
            title: `Escalation — ${ticket.ticketNo}`,
            body: `Ticket ${ticket.ticketNo} (${ticket.issueBrief}) has been open for ${age}h and needs attention.`,
            recipientId: adminId,
            entityType: "Ticket",
            entityId: ticket.id,
          });
        }
      }
    }

    // ── 4. Atomic DB write (sentinels committed before emails fire) ────────
    const dbOps = [
      techNotifData.length &&
        prisma.techNotification.createMany({
          data: techNotifData,
          skipDuplicates: true,
        }),
      adminAssigneeNotifData.length &&
        prisma.notification.createMany({
          data: adminAssigneeNotifData,
          skipDuplicates: true,
        }),
      emailSentinelRows.length &&
        prisma.techNotification.createMany({
          data: emailSentinelRows,
          skipDuplicates: true,
        }),
      adminNotifData.length &&
        prisma.notification.createMany({
          data: adminNotifData,
          skipDuplicates: true,
        }),
    ].filter(Boolean);

    if (dbOps.length) {
      await prisma.$transaction(dbOps as Prisma.PrismaPromise<unknown>[]);
      console.log(
        `[Escalation] DB — tech_notifs=${techNotifData.length}` +
          ` admin_assignee_notifs=${adminAssigneeNotifData.length}` +
          ` email_sentinels=${emailSentinelRows.length}` +
          ` admin_notifs=${adminNotifData.length}`,
      );
    }

    // ── 5. Fire emails AFTER DB commit ─────────────────────────────────────
    if (emailTasks.length) {
      const results = await Promise.allSettled(emailTasks);

      let succeeded = 0;
      let failed = 0;

      results.forEach((result, i) => {
        const ticketNo = emailSentinelRows[i]?.title
          .replace(REMINDER_SENTINEL, "")
          .trim();

        if (result.status === "fulfilled") {
          succeeded++;
          console.log(`[Escalation] ✅ Reminder email sent — ${ticketNo}`);
        } else {
          failed++;
          console.error(
            `[Escalation] ❌ Reminder email FAILED — ${ticketNo} |`,
            result.reason?.message ?? result.reason,
          );
        }
      });

      console.log(
        `[Escalation] Email summary — ✅ sent: ${succeeded}  ❌ failed: ${failed}`,
      );
    }
  } finally {
    await prisma.$queryRaw`SELECT pg_advisory_unlock(${LOCK_KEY}::bigint)`;
  }
}

// ─── Scheduler lifecycle ──────────────────────────────────────────────────────
let task: cron.ScheduledTask | null = null;

export function startEscalationScheduler(): void {
  if (task) return;
  task = cron.schedule("5,35 * * * *", async () => {
    try {
      await run();
    } catch (err: any) {
      console.error("[Escalation] ❌ Unhandled error:", err.message);
    }
  });
  console.log(
    "[Escalation] Scheduler started — runs at :05 and :35 every hour.",
  );
}

export function stopEscalationScheduler(): void {
  task?.stop();
  task = null;
  console.log("[Escalation] Scheduler stopped.");
}
