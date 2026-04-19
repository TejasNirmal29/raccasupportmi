// src/modules/reminder/service.mts

import { AppError } from "@/middlewares/error.middleware.mts";
import type { JWTPayload } from "@/lib/jwt.mts";
import reminderRepository from "./repository.mts";
import { REMINDER_THRESHOLD } from "./interface.mts";
import type { PaginatedReminders } from "./interface.mts";
import type { ReminderListQueryDtoType } from "./dto.mts";

class ReminderService {
  /**
   * Returns open-ticket reminders scoped by role:
   *  - SUPER_ADMIN → all tickets not closed for 24 h
   *  - TECHNICIAN  → only their assigned tickets not closed for 4 h
   */
  async getReminders(
    query: ReminderListQueryDtoType,
    actor: JWTPayload,
  ): Promise<PaginatedReminders> {
    if (actor.role === "SUPER_ADMIN") {
      return reminderRepository.findOpenTickets({
        page:        query.page,
        limit:       query.limit,
        search:      query.search,
        thresholdMs: REMINDER_THRESHOLD.SUPER_ADMIN,
      });
    }

    if (actor.role === "TECHNICIAN") {
      return reminderRepository.findOpenTickets({
        page:         query.page,
        limit:        query.limit,
        search:       query.search,
        technicianId: actor.id,           // scoped to themselves
        thresholdMs:  REMINDER_THRESHOLD.TECHNICIAN,
      });
    }

    throw new AppError("Forbidden", 403);
  }

  /**
   * Badge count — same scoping rules as getReminders.
   * Uses limit:1 to avoid a heavy full scan.
   */
  async getCount(actor: JWTPayload): Promise<{ count: number }> {
    if (actor.role === "SUPER_ADMIN") {
      const result = await reminderRepository.findOpenTickets({
        page: 1, limit: 1, thresholdMs: REMINDER_THRESHOLD.SUPER_ADMIN,
      });
      return { count: result.meta.total };
    }

    if (actor.role === "TECHNICIAN") {
      const result = await reminderRepository.findOpenTickets({
        page: 1, limit: 1, technicianId: actor.id, thresholdMs: REMINDER_THRESHOLD.TECHNICIAN,
      });
      return { count: result.meta.total };
    }

    throw new AppError("Forbidden", 403);
  }
}

export default new ReminderService();
