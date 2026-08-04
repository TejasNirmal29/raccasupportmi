// src/modules/ticket/interface.mts
import type { $Enums } from "@prisma/client.ts";

type TicketStatus = $Enums.TicketStatus;
type TicketPriority = $Enums.TicketPriority;
type ActorType = $Enums.ActorType;
type WarrantyLinkStatus = $Enums.WarrantyLinkStatus;

export interface ITicket {
  id: string;
  ticketNo: string;
  status: TicketStatus;
  priority: TicketPriority;
  source: $Enums.TicketSource;
  branchId: string;

  // ── Customer ──────────────────────────────────────────────────────────────
  customerId: string;
  customer: {
    id: string;
    companyName: string;
    pocName: string;
    pocPhone: string;
    pocEmail: string;
    gmapLink: string | null;
    category: { id: string; name: string };
  };
  secondaryPhone: string | null;

  // ── Product category ──────────────────────────────────────────────────────
  productCategoryId: string;
  productCategory: { id: string; name: string };
  otherProduct: string | null;

  // ── Issue type ────────────────────────────────────────────────────────────
  issueTypeId: string | null;
  issueType: { id: string; name: string } | null;

  // ── Job type (mandatory) ──────────────────────────────────────────────────
  jobTypeId: string;
  jobType: { id: string; name: string; isOther: boolean } | null;

  // ── Warranty / serial ─────────────────────────────────────────────────────
  serialNumber: string | null;
  warrantyId: string | null;
  warrantyLinkStatus: WarrantyLinkStatus;
  warranty: {
    id: string;
    warrantyNo: string;
    status: $Enums.WarrantyStatus;
    expiresAt: Date;
  } | null;

  // ── Content ───────────────────────────────────────────────────────────────
  issueBrief: string;
  description: string | null;
  serviceLocation: string | null;
  callOutcome: string | null;
  workNotes: string | null;
  proofPhotoUrls: string[];

  // ── Actors ────────────────────────────────────────────────────────────────
  technicianId: string | null;
  technician: { id: string; techId: string; fullName: string } | null;
  ticketAssignments: ITicketAssignment[];

  createdByUserId: string | null;
  createdByUser: { id: string; name: string } | null;
  createdByTechId: string | null;
  createdByTech: { id: string; techId: string; fullName: string } | null;

  assignedById: string | null;
  assignedBy: { id: string; name: string } | null;

  closedByActorId: string | null;
  closedByActorType: ActorType | null;

  // ── Timestamps ────────────────────────────────────────────────────────────
  createdAt: Date;
  updatedAt: Date;
  closedAt: Date | null;
}

export interface ITicketAssignment {
  id: string;
  ticketId: string;
  technicianId: string;
  technician: { id: string; techId: string; fullName: string; email: string };
  assignedById: string | null;
  assignedBy: { id: string; name: string } | null;
  assignedAt: Date;
}

export interface ITicketStatusHistory {
  id: string;
  fromStatus: TicketStatus | null;
  toStatus: TicketStatus;
  actorId: string;
  actorName: string;
  actorType: ActorType;
  note: string | null;
  changedAt: Date;
}

// ─── Repository contract ──────────────────────────────────────────────────────
export interface ITicketRepository {
  create(data: CreateTicketData): Promise<ITicket>;
  findById(id: string): Promise<ITicket | null>;
  findAll(filters: TicketFilters): Promise<PaginatedTickets>;
  update(id: string, data: UpdateTicketData): Promise<ITicket>;
  delete(id: string): Promise<void>;
  countAll(): Promise<number>;
  addStatusHistory(data: AddStatusHistoryData): Promise<void>;
  getStatusHistory(ticketId: string): Promise<ITicketStatusHistory[]>;
}

// ─── Data shapes ──────────────────────────────────────────────────────────────
export interface CreateTicketData {
  ticketNo: string;
  customerId: string;
  secondaryPhone?: string | null;
  productCategoryId: string;
  otherProduct?: string | null;
  issueTypeId?: string | null;
  jobTypeId: string;
  serialNumber?: string | null;
  warrantyId?: string | null;
  warrantyLinkStatus?: $Enums.WarrantyLinkStatus;
  priority: TicketPriority;
  issueBrief: string;
  description?: string | null;
  serviceLocation?: string | null;
  technicianId?: string | null;
  assignedById?: string | null;
  createdByUserId?: string | null;
  createdByTechId?: string | null;
  source: $Enums.TicketSource;
  otherJobType?: string | null;
  branchId: string;
}

export interface UpdateTicketData {
  status?: TicketStatus;
  priority?: TicketPriority;
  issueBrief?: string;
  description?: string | null;
  serviceLocation?: string | null;
  secondaryPhone?: string | null;
  serialNumber?: string | null;
  issueTypeId?: string | null;
  jobTypeId?: string;
  otherProduct?: string | null;
  technicianId?: string | null;
  assignedById?: string | null;
  closedByActorId?: string | null;
  closedByActorType?: ActorType | null;
  callOutcome?: string | null;
  workNotes?: string | null;
  proofPhotoUrls?: string[];
  closedAt?: Date | null;
  warrantyId?: string | null;
  otherJobType?: string | null;
  warrantyLinkStatus?: $Enums.WarrantyLinkStatus;
}

export interface AddStatusHistoryData {
  ticketId: string;
  fromStatus: TicketStatus | null;
  toStatus: TicketStatus;
  actorId: string;
  actorName: string;
  actorType: ActorType;
  note?: string | null;
}

export interface TicketFilters {
  page: number;
  limit: number;
  status?: TicketStatus;
  priority?: TicketPriority;
  technicianId?: string;
  productCategoryId?: string;
  jobTypeId?: string;
  search?: string;
  fromDate?: Date;
  toDate?: Date;
  branchId?: string | { in: string[] };
}

export interface PaginatedTickets {
  data: ITicket[];
  meta: { total: number; page: number; limit: number; totalPages: number };
}
