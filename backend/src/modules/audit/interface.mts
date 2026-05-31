import type { AuditAction, ActorType } from "@prisma/client.ts";

export interface IAuditLogItem {
  id: string;
  action: AuditAction;
  entityType: string;
  entityId: string;
  detail: unknown;
  ipAddress: string | null;
  createdAt: Date;
  actorName: string;
  actorType: ActorType;
  performedByUser: { id: string; name: string } | null;
  performedByTech: { id: string; techId: string; fullName: string } | null;
  ticket: { id: string; ticketNo: string } | null;
}

export interface PaginatedAuditLogs {
  data: IAuditLogItem[];
  meta: { total: number; page: number; limit: number; totalPages: number };
}
