import type { $Enums } from "@prisma/client.ts";

type TicketStatus = $Enums.TicketStatus;
type TicketPriority = $Enums.TicketPriority;
type ActorType = $Enums.ActorType;

export interface ITicket {
  id: string;
  ticketNo: string;
  status: TicketStatus;
  priority: TicketPriority;

  customerId: string;
  customer: { id: string; companyName: string; pocName: string; pocPhone: string; pocEmail: string };
  secondaryPhone: string | null;

  productCategoryId: string;
  productCategory: { id: string; name: string };
  otherProduct: string | null;

  issueBrief: string;
  description: string | null;
  serviceLocation: string | null;

  callOutcome: string | null;
  workNotes: string | null;
  proofPhotoUrls: string[];

  technician: { id: string; techId: string; fullName: string } | null;
  technicianId: string | null;

  createdByUserId: string | null;
  createdByUser: { id: string; name: string } | null;
  createdByTechId: string | null;
  createdByTech: { id: string; techId: string; fullName: string } | null;

  assignedById: string | null;
  assignedBy: { id: string; name: string } | null;

  closedByActorId: string | null;
  closedByActorType: ActorType | null;

  createdAt: Date;
  updatedAt: Date;
  closedAt: Date | null;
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

export interface ITicketRepository {
  create(data: CreateTicketData): Promise<ITicket>;
  findById(id: string): Promise<ITicket | null>;
  findAll(filters: TicketFilters): Promise<PaginatedTickets>;
  update(id: string, data: UpdateTicketData): Promise<ITicket>;
  softDelete(id: string): Promise<void>;
  countAll(): Promise<number>;
  addStatusHistory(data: AddStatusHistoryData): Promise<void>;
  getStatusHistory(ticketId: string): Promise<ITicketStatusHistory[]>;
}

export interface CreateTicketData {
  ticketNo: string;
  customerId: string;
  secondaryPhone?: string | null;
  productCategoryId: string;
  otherProduct?: string | null;
  priority: TicketPriority;
  issueBrief: string;
  description?: string | null;
  serviceLocation?: string | null;
  technicianId?: string | null;
  assignedById?: string | null;
  createdByUserId?: string | null;
  createdByTechId?: string | null;
}

export interface UpdateTicketData {
  status?: TicketStatus;
  priority?: TicketPriority;
  issueBrief?: string;
  description?: string | null;
  serviceLocation?: string | null;
  secondaryPhone?: string | null;
  technicianId?: string | null;
  assignedById?: string | null;
  closedByActorId?: string | null;
  closedByActorType?: ActorType | null;
  callOutcome?: string | null;
  workNotes?: string | null;
  proofPhotoUrls?: string[];
  closedAt?: Date | null;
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
  search?: string;
  fromDate?: Date;
  toDate?: Date;
}

export interface PaginatedTickets {
  data: ITicket[];
  meta: { total: number; page: number; limit: number; totalPages: number };
}