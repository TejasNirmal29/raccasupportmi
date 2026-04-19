import {
  AuditAction,
  NotificationType,
  Prisma,
  TicketStatus,
  Role,
  ActorType,
} from "@prisma/client.ts";
import { AppError } from "@/middlewares/error.middleware.mts";
import AuditService from "@/utils/audit.service.mts";
import { prisma } from "@/lib/prisma.mts";
import { generateTicketNo } from "@/utils/generateEntityNo.mts";
import ticketRepository from "./repository.mts";
import type {
  ITicket,
  ITicketStatusHistory,
  PaginatedTickets,
} from "./interface.mts";
import type {
  CreateTicketDtoType,
  UpdateTicketDtoType,
  AssignTechnicianDtoType,
  UpdateStatusDtoType,
  CloseTicketDtoType,
  TicketListQueryDtoType,
} from "./dto.mts";
import type { JWTPayload } from "@/lib/jwt.mts";

const ALLOWED_TRANSITIONS: Record<TicketStatus, TicketStatus[]> = {
  [TicketStatus.PENDING]: [TicketStatus.PARTIAL_DONE, TicketStatus.DONE],
  [TicketStatus.PARTIAL_DONE]: [TicketStatus.PARTIAL_DONE, TicketStatus.DONE],
  [TicketStatus.DONE]: [],
};

function assertValidTransition(from: TicketStatus, to: TicketStatus): void {
  if (!ALLOWED_TRANSITIONS[from]?.includes(to))
    throw new AppError(`Cannot transition ticket from ${from} to ${to}`, 422);
}

function assertTicketAccess(ticket: ITicket, actor: JWTPayload): void {
  if (actor.role === "TECHNICIAN" && ticket.technicianId !== actor.id)
    throw new AppError("You do not have access to this ticket", 403);
}

function actorType(actor: JWTPayload): ActorType {
  return actor.role === "TECHNICIAN" ? ActorType.TECHNICIAN : ActorType.USER;
}

async function getSuperAdminIds(): Promise<string[]> {
  const admins = await prisma.user.findMany({
    where: { role: Role.SUPER_ADMIN, isActive: true },
    select: { id: true },
  });
  return admins.map((a) => a.id);
}

async function sendNotifications(
  recipientIds: string[],
  payload: {
    type: NotificationType;
    title: string;
    body: string;
    entityType: string;
    entityId: string;
  },
): Promise<void> {
  if (!recipientIds.length) return;
  try {
    await prisma.notification.createMany({
      data: recipientIds.map((recipientId) => ({ ...payload, recipientId })),
    });
  } catch (err) {
    console.error("[notify] sendNotifications failed:", err);
  }
}

async function sendTechNotification(
  technicianId: string,
  payload: {
    type: NotificationType;
    title: string;
    body: string;
    entityType: string;
    entityId: string;
  },
): Promise<void> {
  try {
    await prisma.techNotification.create({
      data: { ...payload, recipientId: technicianId },
    });
  } catch (err) {
    console.error("[notify] sendTechNotification failed:", err);
  }
}

class TicketService {
  private async fetchAndAuthorize(
    id: string,
    actor: JWTPayload,
  ): Promise<ITicket> {
    const ticket = await ticketRepository.findById(id);
    if (!ticket) throw new AppError("Ticket not found", 404);
    assertTicketAccess(ticket, actor);
    return ticket;
  }

  async createTicket(
    dto: CreateTicketDtoType,
    actor: JWTPayload,
    ip?: string,
  ): Promise<ITicket> {
    const customer = await prisma.customer.findFirst({
      where: { id: dto.customerId, isActive: true },
      select: {
        id: true,
        companyName: true,
        pocName: true,
        pocPhone: true,
        pocEmail: true,
      },
    });
    if (!customer) throw new AppError("Customer not found or inactive", 404);

    const category = await prisma.productCategory.findFirst({
      where: { id: dto.productCategoryId, isActive: true },
      select: { id: true, name: true },
    });
    if (!category)
      throw new AppError("Product category not found or inactive", 404);

    const isOther = category.name.toUpperCase() === "OTHER";
    const otherProduct = dto.otherProduct?.trim() || undefined;
    if (isOther && !otherProduct)
      throw new AppError(
        'otherProduct is required when category is "Other"',
        422,
      );
    if (!isOther && otherProduct)
      throw new AppError(
        'otherProduct is only allowed when category is "Other"',
        422,
      );

    // Determine actor context
    const isTech = actor.role === Role.TECHNICIAN;
    const technicianId = isTech ? actor.id : (dto.technicianId ?? null);
    const assignedById = technicianId ? (isTech ? null : actor.id) : null;

    if (!isTech && dto.technicianId) {
      const tech = await prisma.technician.findFirst({
        where: { id: dto.technicianId, isActive: true },
        select: { id: true },
      });
      if (!tech) throw new AppError("Technician not found or inactive", 404);
    }

    const ticket = await prisma.$transaction(
      async (tx) => {
        const ticketNo = await generateTicketNo(tx);
        const created = await tx.ticket.create({
          data: {
            ticketNo,
            customerId: customer.id,
            secondaryPhone: dto.secondaryPhone ?? null,
            productCategoryId: dto.productCategoryId,
            otherProduct: isOther ? (otherProduct ?? null) : null,
            priority: dto.priority,
            issueBrief: dto.issueBrief,
            description: dto.description ?? null,
            serviceLocation: dto.serviceLocation ?? null,
            technicianId,
            assignedById,
            createdByUserId: isTech ? null : actor.id,
            createdByTechId: isTech ? actor.id : null,
          },
          include: ticketRepository.include,
        });

        await tx.ticketStatusHistory.create({
          data: {
            ticketId: created.id,
            fromStatus: null,
            toStatus: TicketStatus.PENDING,
            actorId: actor.id,
            actorName: actor.name,
            actorType: actorType(actor),
            note: "Ticket created",
          },
        });

        return created;
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );

    void AuditService.log({
      action: AuditAction.TICKET_CREATED,
      entityType: "Ticket",
      entityId: ticket.id,
      performedById: actor.id,
      ticketId: ticket.id,
      detail: {
        ticketNo: ticket.ticketNo,
        customerId: customer.id,
        priority: dto.priority,
      },
      ipAddress: ip,
    }).catch((err) => console.error("[audit] createTicket failed:", err));

    void getSuperAdminIds()
      .then((ids) =>
        sendNotifications(ids, {
          type: NotificationType.TICKET_CREATED,
          title: "New Ticket Created",
          body: `Ticket ${ticket.ticketNo} — "${ticket.issueBrief}" raised for ${customer.companyName}.`,
          entityType: "Ticket",
          entityId: ticket.id,
        }),
      )
      .catch((err) => console.error("[notify] createTicket failed:", err));

    if (technicianId) {
      void sendTechNotification(technicianId, {
        type: NotificationType.TECHNICIAN_ASSIGNED,
        title: "New Ticket Assigned",
        body: `Ticket ${ticket.ticketNo} — "${ticket.issueBrief}" has been assigned to you.`,
        entityType: "Ticket",
        entityId: ticket.id,
      }).catch((err) =>
        console.error("[notify] techAssign on create failed:", err),
      );
    }

    return ticket as unknown as ITicket;
  }

  async getAllTickets(
    query: TicketListQueryDtoType,
    actor: JWTPayload,
  ): Promise<PaginatedTickets> {
    return ticketRepository.findAll({
      page: query.page,
      limit: query.limit,
      status: query.status,
      priority: query.priority,
      technicianId: actor.role === "TECHNICIAN" ? actor.id : undefined,
      search: query.search,
      fromDate: query.fromDate,
      toDate: query.toDate,
    });
  }

  async getTicketById(id: string, actor: JWTPayload): Promise<ITicket> {
    return this.fetchAndAuthorize(id, actor);
  }

  async getStatusHistory(
    id: string,
    actor: JWTPayload,
  ): Promise<ITicketStatusHistory[]> {
    await this.fetchAndAuthorize(id, actor);
    return ticketRepository.getStatusHistory(id);
  }

  async updateTicket(
    id: string,
    dto: UpdateTicketDtoType,
    actor: JWTPayload,
    ip?: string,
  ): Promise<ITicket> {
    const ticket = await ticketRepository.findById(id);
    if (!ticket) throw new AppError("Ticket not found", 404);
    if (ticket.status === TicketStatus.DONE)
      throw new AppError("Cannot edit a closed ticket", 422);

    const changes: Record<string, { from: unknown; to: unknown }> = {};
    if (dto.priority !== undefined && dto.priority !== ticket.priority)
      changes.priority = { from: ticket.priority, to: dto.priority };
    if (dto.issueBrief !== undefined && dto.issueBrief !== ticket.issueBrief)
      changes.issueBrief = { from: ticket.issueBrief, to: dto.issueBrief };
    if (dto.description !== undefined && dto.description !== ticket.description)
      changes.description = { from: ticket.description, to: dto.description };
    if (
      dto.serviceLocation !== undefined &&
      dto.serviceLocation !== ticket.serviceLocation
    )
      changes.serviceLocation = {
        from: ticket.serviceLocation,
        to: dto.serviceLocation,
      };
    if (
      dto.secondaryPhone !== undefined &&
      dto.secondaryPhone !== ticket.secondaryPhone
    )
      changes.secondaryPhone = {
        from: ticket.secondaryPhone,
        to: dto.secondaryPhone,
      };
    if (!Object.keys(changes).length) return ticket;

    const updated = await prisma.$transaction(async (tx) => {
      const result = await tx.ticket.update({
        where: { id },
        data: {
          ...(dto.priority !== undefined && { priority: dto.priority }),
          ...(dto.issueBrief !== undefined && { issueBrief: dto.issueBrief }),
          ...(dto.description !== undefined && {
            description: dto.description,
          }),
          ...(dto.serviceLocation !== undefined && {
            serviceLocation: dto.serviceLocation,
          }),
          ...(dto.secondaryPhone !== undefined && {
            secondaryPhone: dto.secondaryPhone,
          }),
        },
        include: ticketRepository.include,
      });

      await tx.ticketStatusHistory.create({
        data: {
          ticketId: id,
          fromStatus: ticket.status,
          toStatus: ticket.status,
          actorId: actor.id,
          actorName: actor.name,
          actorType: actorType(actor),
          note: `Fields updated: ${Object.keys(changes).join(", ")}`,
        },
      });

      return result;
    });

    void AuditService.log({
      action: AuditAction.TICKET_UPDATED,
      entityType: "Ticket",
      entityId: id,
      performedById: actor.id,
      ticketId: id,
      detail: { changes },
      ipAddress: ip,
    }).catch((err) => console.error("[audit] updateTicket failed:", err));

    return updated as unknown as ITicket;
  }

  async assignTechnician(
    id: string,
    dto: AssignTechnicianDtoType,
    actor: JWTPayload,
    ip?: string,
  ): Promise<ITicket> {
    const ticket = await ticketRepository.findById(id);
    if (!ticket) throw new AppError("Ticket not found", 404);
    if (ticket.status === TicketStatus.DONE)
      throw new AppError("Cannot assign technician to a closed ticket", 422);
    if (ticket.technicianId === dto.technicianId) return ticket;

    const tech = await prisma.technician.findFirst({
      where: { id: dto.technicianId, isActive: true },
      select: { id: true, fullName: true },
    });
    if (!tech) throw new AppError("Technician not found or inactive", 404);

    const isReassignment = !!ticket.technicianId;

    const updated = await prisma.$transaction(async (tx) => {
      const result = await tx.ticket.update({
        where: { id },
        data: { technicianId: dto.technicianId, assignedById: actor.id },
        include: ticketRepository.include,
      });

      await tx.ticketStatusHistory.create({
        data: {
          ticketId: id,
          fromStatus: ticket.status,
          toStatus: ticket.status,
          actorId: actor.id,
          actorName: actor.name,
          actorType: ActorType.USER,
          note: isReassignment
            ? `Technician reassigned to "${tech.fullName}"`
            : `Technician "${tech.fullName}" assigned`,
        },
      });

      return result;
    });

    void AuditService.log({
      action: AuditAction.TECHNICIAN_ASSIGNED,
      entityType: "Ticket",
      entityId: id,
      performedById: actor.id,
      ticketId: id,
      detail: {
        technicianId: dto.technicianId,
        techName: tech.fullName,
        isReassignment,
      },
      ipAddress: ip,
    }).catch((err) => console.error("[audit] assignTechnician failed:", err));

    void sendTechNotification(dto.technicianId, {
      type: NotificationType.TECHNICIAN_ASSIGNED,
      title: isReassignment
        ? "Ticket Reassigned to You"
        : "New Ticket Assigned",
      body: `Ticket ${updated.ticketNo} — "${updated.issueBrief}" has been assigned to you.`,
      entityType: "Ticket",
      entityId: id,
    }).catch((err) => console.error("[notify] assignTechnician failed:", err));

    return updated as unknown as ITicket;
  }

  async updateStatus(
    id: string,
    dto: UpdateStatusDtoType,
    actor: JWTPayload,
    ip?: string,
  ): Promise<ITicket> {
    const ticket = await this.fetchAndAuthorize(id, actor);
    assertValidTransition(ticket.status, dto.status);

    const updated = await prisma.$transaction(async (tx) => {
      const proofPhotoUrls = dto.proofPhotoUrls?.length
        ? Array.from(
            new Set([...(ticket.proofPhotoUrls ?? []), ...dto.proofPhotoUrls]),
          )
        : ticket.proofPhotoUrls;

      const result = await tx.ticket.update({
        where: { id },
        data: { status: dto.status, proofPhotoUrls },
        include: ticketRepository.include,
      });

      await tx.ticketStatusHistory.create({
        data: {
          ticketId: id,
          fromStatus: ticket.status,
          toStatus: dto.status,
          actorId: actor.id,
          actorName: actor.name,
          actorType: actorType(actor),
          note: dto.note ?? null,
        },
      });

      return result;
    });

    void AuditService.log({
      action: AuditAction.TICKET_STATUS_CHANGED,
      entityType: "Ticket",
      entityId: id,
      performedById: actor.id,
      ticketId: id,
      detail: { from: ticket.status, to: dto.status, note: dto.note },
      ipAddress: ip,
    }).catch((err) => console.error("[audit] updateStatus failed:", err));

    return updated as unknown as ITicket;
  }

  async closeTicket(
    id: string,
    dto: CloseTicketDtoType,
    actor: JWTPayload,
    ip?: string,
  ): Promise<ITicket> {
    const ticket = await this.fetchAndAuthorize(id, actor);
    if (ticket.status === TicketStatus.DONE)
      throw new AppError("Ticket is already closed", 422);
    assertValidTransition(ticket.status, TicketStatus.DONE);

    const updated = await prisma.$transaction(async (tx) => {
      const result = await tx.ticket.update({
        where: { id },
        data: {
          status: TicketStatus.DONE,
          callOutcome: dto.callOutcome,
          workNotes: dto.workNotes,
          proofPhotoUrls: dto.proofPhotoUrls,
          closedByActorId: actor.id,
          closedByActorType: actorType(actor),
          closedAt: new Date(),
        },
        include: ticketRepository.include,
      });

      await tx.ticketStatusHistory.create({
        data: {
          ticketId: id,
          fromStatus: ticket.status,
          toStatus: TicketStatus.DONE,
          actorId: actor.id,
          actorName: actor.name,
          actorType: actorType(actor),
          note: dto.note ?? "Ticket closed",
        },
      });

      return result;
    });

    void AuditService.log({
      action: AuditAction.TICKET_CLOSED,
      entityType: "Ticket",
      entityId: id,
      performedById: actor.id,
      ticketId: id,
      detail: { callOutcome: dto.callOutcome, closedByRole: actor.role },
      ipAddress: ip,
    }).catch((err) => console.error("[audit] closeTicket failed:", err));

    void getSuperAdminIds()
      .then((ids) =>
        sendNotifications(ids, {
          type: NotificationType.TICKET_CLOSED,
          title: "Ticket Closed",
          body: `Ticket ${ticket.ticketNo} — "${ticket.issueBrief}" closed by ${actor.name}.`,
          entityType: "Ticket",
          entityId: id,
        }),
      )
      .catch((err) => console.error("[notify] closeTicket failed:", err));

    return updated as ITicket;
  }

  async deleteTicket(
    id: string,
    actor: JWTPayload,
    ip?: string,
  ): Promise<void> {
    const ticket = await ticketRepository.findById(id);
    if (!ticket) throw new AppError("Ticket not found", 404);

    if (ticket.status !== TicketStatus.DONE && ticket.technicianId)
      throw new AppError(
        "Cannot delete a ticket with an active technician assignment. Close the ticket first.",
        400,
      );

    await ticketRepository.softDelete(id);

    void AuditService.log({
      action: AuditAction.TICKET_DELETED,
      entityType: "Ticket",
      entityId: id,
      performedById: actor.id,
      ticketId: id,
      detail: { deleted: true, ticketNo: ticket.ticketNo },
      ipAddress: ip,
    }).catch((err) => console.error("[audit] deleteTicket failed:", err));
  }
}

export default new TicketService();
