import cron from "node-cron";
import quotationService from "@/modules/quotations/service.mts";

let task: cron.ScheduledTask | null = null;

/** Daily at 01:00 — mark past-validity SENT quotes as EXPIRED (DRAFT exempt) */
export function startQuotationExpireScheduler(): void {
  if (task) return;
  task = cron.schedule("0 1 * * *", async () => {
    try {
      const count = await quotationService.autoExpireQuotations();
      if (count > 0) {
        console.log(`[scheduler] Auto-expired ${count} quotation(s)`);
      }
    } catch (err) {
      console.error("[scheduler] Quotation auto-expire failed:", err);
    }
  });
}

export function stopQuotationExpireScheduler(): void {
  task?.stop();
  task = null;
}
