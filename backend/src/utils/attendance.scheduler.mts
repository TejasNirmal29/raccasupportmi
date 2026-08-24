import cron from "node-cron";
import attendanceService from "@/modules/attendance/service.mts";

let task: cron.ScheduledTask | null = null;

async function runAutoClockOut(): Promise<void> {
  try {
    const count = await attendanceService.autoClockOutOverdue();
    if (count > 0) {
      console.log(`[scheduler] Auto clock-out closed ${count} session(s)`);
    }
  } catch (err) {
    console.error("[scheduler] Attendance auto clock-out failed:", err);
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
