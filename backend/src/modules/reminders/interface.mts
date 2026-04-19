// src/modules/reminder/interface.mts

export const REMINDER_THRESHOLD = {
  SUPER_ADMIN: 24 * 60 * 60 * 1000, // 24 hours in ms
  TECHNICIAN: 4 * 60 * 60 * 1000,   //  4 hours in ms
} as const;

export interface IReminder {
  id: string;
  ticketNo: string;
  issueBrief: string;
  status: string;
  priority: string;
  createdAt: Date;
  hoursOpen: number;
  technicianId: string | null;
  customerId: string;
  companyName: string;
}

export interface PaginatedReminders {
  data: IReminder[];
  meta: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  };
}

export interface ReminderFilters {
  page: number;
  limit: number;
  search?: string;
  /** If provided, only return tickets assigned to this technician */
  technicianId?: string;
  /** Threshold in ms — tickets older than this are surfaced */
  thresholdMs: number;
}
