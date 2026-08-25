import cron from "node-cron";
import { prisma } from "@/lib/prisma.mts";
import attendanceService from "@/modules/attendance/service.mts";

/** Distinct from escalation scheduler lock (111_222_333). */
const LOCK_KEY = 111_222_334n;

let task: cron.ScheduledTask | null = null;

async function runAutoClockOut(): Promise<void> {
  const [{ acquired }] = await prisma.$queryRaw<[{ acquired: boolean }]>`
    SELECT pg_try_advisory_lock(${LOCK_KEY}::bigint) AS acquired
  `;
  if (!acquired) return;

  try {
    const count = await attendanceService.autoClockOutOverdue();
    if (count > 0) {
      console.log(`[scheduler] Auto clock-out closed ${count} session(s)`);
    }
  } catch (err) {
    console.error("[scheduler] Attendance auto clock-out failed:", err);
  } finally {
    await prisma.$queryRaw`SELECT pg_advisory_unlock(${LOCK_KEY}::bigint)`;
  }
}

/** Every 5 minutes — close leftover open sessions past the settings cutoff. */
export function startAttendanceAutoClockOutScheduler(): void {
  if (task) return;
  void runAutoClockOut();
  task = cron.schedule("*/5 * * * *", () => {
    void runAutoClockOut();
  });
}

export function stopAttendanceAutoClockOutScheduler(): void {
  task?.stop();
  task = null;
}
