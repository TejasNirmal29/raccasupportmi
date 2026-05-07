// src/modules/ticket/service.mts
import {
  AuditAction,
  NotificationType,
  Prisma,
  TicketStatus,
  WarrantyLinkStatus,
  WarrantyStatus,
  Role,
  ActorType,
} from "@prisma/client.ts";
import { AppError } from "@/middlewares/error.middleware.mts";
import AuditService from "@/utils/audit.service.mts";
import MailService from "@/utils/mailer.mts";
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

// ─── Transition table ─────────────────────────────────────────────────────────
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

function resolveActorType(actor: JWTPayload): ActorType {
  return actor.role === "TECHNICIAN" ? ActorType.TECHNICIAN : ActorType.USER;
}

// ─── Notification helpers ─────────────────────────────────────────────────────
async function getSuperAdminIds(): Promise<string[]> {
  const admins = await prisma.user.findMany({
    where: { role: Role.SUPER_ADMIN, isActive: true },
    select: { id: true },
  });
  return admins.map((a) => a.id);
}

async function sendAdminNotifications(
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
  await prisma.notification.createMany({
    data: recipientIds.map((recipientId) => ({ ...payload, recipientId })),
  });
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
  await prisma.techNotification.create({
    data: { ...payload, recipientId: technicianId },
  });
}

// ─── Warranty auto-link ───────────────────────────────────────────────────────
// Checks if a serial number maps to an active/expired warranty for this customer.
// Returns the warrantyId and correct WarrantyLinkStatus.
// VOID warranties are treated the same as no warranty found.
async function resolveWarrantyLink(
  customerId: string,
  serialNumber?: string | null,
): Promise<{
  warrantyId: string | null;
  warrantyLinkStatus: WarrantyLinkStatus;
}> {
  if (!serialNumber) {
    return {
      warrantyId: null,
      warrantyLinkStatus: WarrantyLinkStatus.NOT_LINKED,
    };
  }

  const warranty = await prisma.warranty.findUnique({
    where: { customerId_serialNumber: { customerId, serialNumber } },
    select: { id: true, status: true },
  });

  if (!warranty || warranty.status === WarrantyStatus.VOID) {
    return {
      warrantyId: null,
      warrantyLinkStatus: WarrantyLinkStatus.NOT_LINKED,
    };
  }

  return {
    warrantyId: warranty.id,
    warrantyLinkStatus:
      warranty.status === WarrantyStatus.ACTIVE
        ? WarrantyLinkStatus.LINKED_IN_WARRANTY
        : WarrantyLinkStatus.LINKED_EXPIRED,
  };
}

// ══════════════════════════════════════════════════════════════════════════════
class TicketService {
  // ─── Private: fetch + authorize ─────────────────────────────────────────────
  private async fetchAndAuthorize(
    id: string,
    actor: JWTPayload,
  ): Promise<ITicket> {
    const ticket = await ticketRepository.findById(id);
    if (!ticket) throw new AppError("Ticket not found", 404);
    assertTicketAccess(ticket, actor);
    return ticket;
  }

  // ─── Create ──────────────────────────────────────────────────────────────────
  async createTicket(
    dto: CreateTicketDtoType,
    actor: JWTPayload,
    ip?: string,
  ): Promise<ITicket> {
    // ── 1. Validate customer ──────────────────────────────────────────────────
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

    // ── 2. Validate product category ──────────────────────────────────────────
    const category = await prisma.productCategory.findUnique({
      where: { id: dto.productCategoryId },
      select: { id: true, name: true, isOther: true },
    });
    if (!category) throw new AppError("Product category not found", 404);

    if (category.isOther && !dto.otherProduct?.trim()) {
      throw new AppError(
        'otherProduct is required when category is "Other"',
        422,
      );
    }
    if (!category.isOther && dto.otherProduct) {
      throw new AppError(
        'otherProduct is only allowed when category is "Other"',
        422,
      );
    }

    // ── 3. Validate issue type ────────────────────────────────────────────────
    let issueIsOther = false;
    if (dto.issueTypeId) {
      const issue = await prisma.issueType.findFirst({
        where: {
          id: dto.issueTypeId,
          productCategoryId: dto.productCategoryId,
        },
        select: { id: true, isOther: true },
      });
      if (!issue) {
        throw new AppError(
          "Issue type not found or does not belong to the selected product category",
          404,
        );
      }
      issueIsOther = issue.isOther;
    }

    if (issueIsOther && !dto.otherIssue?.trim()) {
      throw new AppError(
        'otherIssue is required when issue type is "Other"',
        422,
      );
    }
    if (!issueIsOther && dto.otherIssue && dto.issueTypeId) {
      throw new AppError(
        'otherIssue is only allowed when issue type is "Other"',
        422,
      );
    }

    // ── 4. Validate job type ──────────────────────────────────────────────────
    const jobType = await prisma.jobType.findUnique({
      where: { id: dto.jobTypeId },
      select: { id: true, isOther: true },
    });
    if (!jobType) throw new AppError("Job type not found", 404);

    if (jobType.isOther && !dto.otherJobType?.trim()) {
      throw new AppError(
        'otherJobType is required when job type is "Other"',
        422,
      );
    }
    if (!jobType.isOther && dto.otherJobType) {
      throw new AppError(
        'otherJobType is only allowed when job type is "Other"',
        422,
      );
    }

    // ── 5. Validate technician (if provided) ──────────────────────────────────
    const isTech = actor.role === Role.TECHNICIAN;
    const technicianId = isTech ? actor.id : (dto.technicianId ?? null);
    const assignedById = technicianId && !isTech ? actor.id : null;

    if (!isTech && dto.technicianId) {
      const tech = await prisma.technician.findFirst({
        where: { id: dto.technicianId, isActive: true },
        select: { id: true },
      });
      if (!tech) throw new AppError("Technician not found or inactive", 404);
    }

    // ── 6. Auto-resolve warranty link from serial number ──────────────────────
    const { warrantyId, warrantyLinkStatus } = await resolveWarrantyLink(
      customer.id,
      dto.serialNumber,
    );

    // ── 7. Create ticket + initial status history in one transaction ──────────
    const ticket = await prisma.$transaction(
      async (tx) => {
        const ticketNo = await generateTicketNo(tx);

        const created = await tx.ticket.create({
          data: {
            ticketNo,
            source: isTech ? "TECH_APP" : "ADMIN_PORTAL",
            customerId: customer.id,
            secondaryPhone: dto.secondaryPhone ?? null,
            productCategoryId: dto.productCategoryId,
            otherProduct: category.isOther
              ? (dto.otherProduct?.trim() ?? null)
              : null,
            issueTypeId: dto.issueTypeId ?? null,
            otherIssue: dto.otherIssue ?? null,
            jobTypeId: dto.jobTypeId,
            otherJobType: jobType.isOther
              ? (dto.otherJobType?.trim() ?? null)
              : null,
            serialNumber: dto.serialNumber ?? null,
            warrantyId,
            warrantyLinkStatus,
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
            actorType: resolveActorType(actor),
            note: "Ticket created",
          },
        });

        return created;
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );

    // ── 8. Fire-and-forget: audit + notifications + customer email ────────────
    void AuditService.log({
      action: AuditAction.TICKET_CREATED,
      entityType: "Ticket",
      entityId: ticket.id,
      actorName: actor.name,
      actorType: resolveActorType(actor),
      ticketId: ticket.id,
      detail: {
        ticketNo: ticket.ticketNo,
        customerId: customer.id,
        jobTypeId: dto.jobTypeId,
        warrantyLinkStatus,
        priority: dto.priority,
      },
      ipAddress: ip,
    }).catch((err) => console.error("[audit] createTicket failed:", err));

    void getSuperAdminIds()
      .then((ids) =>
        sendAdminNotifications(ids, {
          type: NotificationType.TICKET_CREATED,
          title: "New Ticket Created",
          body: `Ticket ${ticket.ticketNo} — "${ticket.issueBrief}" raised for ${customer.companyName}.`,
          entityType: "Ticket",
          entityId: ticket.id,
        }),
      )
      .catch((err) =>
        console.error("[notify] createTicket admin failed:", err),
      );

    if (technicianId) {
      void sendTechNotification(technicianId, {
        type: NotificationType.TECHNICIAN_ASSIGNED,
        title: "New Ticket Assigned",
        body: `Ticket ${ticket.ticketNo} — "${ticket.issueBrief}" has been assigned to you.`,
        entityType: "Ticket",
        entityId: ticket.id,
      }).catch((err) =>
        console.error("[notify] createTicket tech failed:", err),
      );
    }

    // ── Customer email — ticket created ───────────────────────────────────────
    void MailService.sendTicketCreated([customer.pocEmail], {
      ticketNo: ticket.ticketNo,
      issueBrief: ticket.issueBrief,
      priority: dto.priority,
      companyName: customer.companyName,
      serviceName: category.name,
      createdBy: actor.name,
      pocName: customer.pocName,
      pocEmail: customer.pocEmail,
      pocPhone: customer.pocPhone,
    }).catch((err) =>
      console.error("[mail] createTicket customer failed:", err),
    );

    return ticket as unknown as ITicket;
  }

  // ─── Get all ─────────────────────────────────────────────────────────────────
  async getAllTickets(
    query: TicketListQueryDtoType,
    actor: JWTPayload,
  ): Promise<PaginatedTickets> {
    return ticketRepository.findAll({
      page: query.page,
      limit: query.limit,
      status: query.status,
      priority: query.priority,
      productCategoryId: query.productCategoryId,
      jobTypeId: query.jobTypeId,
      // TECHNICIAN always scoped to own tickets; admin can optionally filter by tech
      technicianId: actor.role === "TECHNICIAN" ? actor.id : query.technicianId,
      search: query.search,
      fromDate: query.fromDate,
      toDate: query.toDate,
    });
  }

  // ─── Get by id ───────────────────────────────────────────────────────────────
  async getTicketById(id: string, actor: JWTPayload): Promise<ITicket> {
    return this.fetchAndAuthorize(id, actor);
  }

  // ─── Status history ──────────────────────────────────────────────────────────
  async getStatusHistory(
    id: string,
    actor: JWTPayload,
  ): Promise<ITicketStatusHistory[]> {
    await this.fetchAndAuthorize(id, actor);
    return ticketRepository.getStatusHistory(id);
  }

  // ─── Update ticket fields (SUPER_ADMIN) ──────────────────────────────────────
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

    // Validate jobType if changing
    if (dto.jobTypeId) {
      const jt = await prisma.jobType.findUnique({
        where: { id: dto.jobTypeId },
        select: { id: true, isOther: true },
      });
      if (!jt) throw new AppError("Job type not found", 404);

      if (jt.isOther && !dto.otherJobType?.trim()) {
        throw new AppError(
          'otherJobType is required when job type is "Other"',
          422,
        );
      }
      if (!jt.isOther && dto.otherJobType) {
        throw new AppError(
          'otherJobType is only allowed when job type is "Other"',
          422,
        );
      }
    }

    // Validate issueType if changing (must belong to same product category)
    if (dto.issueTypeId) {
      const it = await prisma.issueType.findFirst({
        where: {
          id: dto.issueTypeId,
          productCategoryId: ticket.productCategoryId,
        },
        select: { id: true },
      });
      if (!it)
        throw new AppError(
          "Issue type not found or does not belong to this ticket's product category",
          404,
        );
    }

    // Track changes for audit
    const changes: Record<string, { from: unknown; to: unknown }> = {};
    const trackable: (keyof UpdateTicketDtoType)[] = [
      "priority",
      "issueBrief",
      "description",
      "serviceLocation",
      "secondaryPhone",
      "serialNumber",
      "issueTypeId",
      "otherIssue",
      "jobTypeId",
      "otherJobType",
      "otherProduct",
    ];
    for (const key of trackable) {
      if (dto[key] !== undefined && dto[key] !== (ticket as any)[key]) {
        changes[key] = { from: (ticket as any)[key], to: dto[key] };
      }
    }
    if (!Object.keys(changes).length) return ticket;

    // Re-resolve warranty link if serial number changed
    let warrantyPatch: {
      warrantyId?: string | null;
      warrantyLinkStatus?: (typeof WarrantyLinkStatus)[keyof typeof WarrantyLinkStatus];
    } = {};

    if (
      dto.serialNumber !== undefined &&
      dto.serialNumber !== ticket.serialNumber
    ) {
      const resolved = await resolveWarrantyLink(
        ticket.customerId,
        dto.serialNumber,
      );
      warrantyPatch = resolved;
      changes.warrantyLinkStatus = {
        from: ticket.warrantyLinkStatus,
        to: resolved.warrantyLinkStatus,
      };
    }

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
          ...(dto.serialNumber !== undefined && {
            serialNumber: dto.serialNumber,
          }),
          ...(dto.issueTypeId !== undefined && {
            issueTypeId: dto.issueTypeId,
          }),
          ...(dto.otherIssue !== undefined && { otherIssue: dto.otherIssue }),
          ...(dto.jobTypeId !== undefined && { jobTypeId: dto.jobTypeId }),
          ...(dto.otherJobType !== undefined && {
            otherJobType: dto.otherJobType,
          }),
          ...(dto.otherProduct !== undefined && {
            otherProduct: dto.otherProduct,
          }),
          ...warrantyPatch,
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
          actorType: resolveActorType(actor),
          note: `Fields updated: ${Object.keys(changes).join(", ")}`,
        },
      });

      return result;
    });

    void AuditService.log({
      action: AuditAction.TICKET_UPDATED,
      entityType: "Ticket",
      entityId: id,
      actorName: actor.name,
      actorType: resolveActorType(actor),
      ticketId: id,
      detail: { changes },
      ipAddress: ip,
    }).catch((err) => console.error("[audit] updateTicket failed:", err));

    return updated as unknown as ITicket;
  }

  // ─── Assign technician ───────────────────────────────────────────────────────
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
          actorType: resolveActorType(actor),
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
      actorName: actor.name,
      actorType: resolveActorType(actor),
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
    }).catch((err) =>
      console.error("[notify] assignTechnician tech failed:", err),
    );

    // ── Customer email — technician assigned ──────────────────────────────────
    // ticket.customer is always populated via ticketInclude
    void MailService.sendTechnicianAssigned([ticket.customer.pocEmail], {
      ticketNo: ticket.ticketNo,
      issueBrief: ticket.issueBrief,
      companyName: ticket.customer.companyName,
      serviceName: ticket.productCategory.name,
      technicianName: tech.fullName,
      isReassignment,
    }).catch((err) =>
      console.error("[mail] assignTechnician customer failed:", err),
    );

    return updated as unknown as ITicket;
  }

  // ─── Update status ───────────────────────────────────────────────────────────
  async updateStatus(
    id: string,
    dto: UpdateStatusDtoType,
    actor: JWTPayload,
    ip?: string,
  ): Promise<ITicket> {
    const ticket = await this.fetchAndAuthorize(id, actor);
    assertValidTransition(ticket.status, dto.status);

    const updated = await prisma.$transaction(async (tx) => {
      const merged = dto.proofPhotoUrls?.length
        ? Array.from(
            new Set([...(ticket.proofPhotoUrls ?? []), ...dto.proofPhotoUrls]),
          )
        : ticket.proofPhotoUrls;

      const result = await tx.ticket.update({
        where: { id },
        data: { status: dto.status, proofPhotoUrls: merged },
        include: ticketRepository.include,
      });

      await tx.ticketStatusHistory.create({
        data: {
          ticketId: id,
          fromStatus: ticket.status,
          toStatus: dto.status,
          actorId: actor.id,
          actorName: actor.name,
          actorType: resolveActorType(actor),
          note: dto.note ?? null,
        },
      });

      return result;
    });

    void AuditService.log({
      action: AuditAction.TICKET_STATUS_CHANGED,
      entityType: "Ticket",
      entityId: id,
      actorName: actor.name,
      actorType: resolveActorType(actor),
      ticketId: id,
      detail: { from: ticket.status, to: dto.status, note: dto.note },
      ipAddress: ip,
    }).catch((err) => console.error("[audit] updateStatus failed:", err));

    return updated as unknown as ITicket;
  }

  // ─── Close ticket ────────────────────────────────────────────────────────────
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

    const merged = dto.proofPhotoUrls?.length
      ? Array.from(
          new Set([...(ticket.proofPhotoUrls ?? []), ...dto.proofPhotoUrls]),
        )
      : ticket.proofPhotoUrls;

    const updated = await prisma.$transaction(async (tx) => {
      const result = await tx.ticket.update({
        where: { id },
        data: {
          status: TicketStatus.DONE,
          callOutcome: dto.callOutcome,
          workNotes: dto.workNotes,
          proofPhotoUrls: merged,
          closedByActorId: actor.id,
          closedByActorType: resolveActorType(actor),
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
          actorType: resolveActorType(actor),
          note: dto.note ?? "Ticket closed",
        },
      });

      return result;
    });

    void AuditService.log({
      action: AuditAction.TICKET_CLOSED,
      entityType: "Ticket",
      entityId: id,
      actorName: actor.name,
      actorType: resolveActorType(actor),
      ticketId: id,
      detail: { callOutcome: dto.callOutcome, closedByRole: actor.role },
      ipAddress: ip,
    }).catch((err) => console.error("[audit] closeTicket failed:", err));

    void getSuperAdminIds()
      .then((ids) =>
        sendAdminNotifications(ids, {
          type: NotificationType.TICKET_CLOSED,
          title: "Ticket Closed",
          body: `Ticket ${ticket.ticketNo} — "${ticket.issueBrief}" closed by ${actor.name}.`,
          entityType: "Ticket",
          entityId: id,
        }),
      )
      .catch((err) => console.error("[notify] closeTicket admin failed:", err));

    // ── Customer email — ticket closed ────────────────────────────────────────
    void MailService.sendTicketClosed([ticket.customer.pocEmail], {
      ticketNo: ticket.ticketNo,
      issueBrief: ticket.issueBrief,
      companyName: ticket.customer.companyName,
      closedBy: actor.name,
      // callOutcome from dto — shown in email only if provided
      ...(dto.callOutcome ? { callOutcome: dto.callOutcome } : {}),
    }).catch((err) =>
      console.error("[mail] closeTicket customer failed:", err),
    );

    return updated as ITicket;
  }

  // ─── Delete (system admin only) ──────────────────────────────────────────────
  async deleteTicket(
    id: string,
    actor: JWTPayload,
    ip?: string,
  ): Promise<void> {
    const ticket = await ticketRepository.findById(id);
    if (!ticket) throw new AppError("Ticket not found", 404);

    if (ticket.status !== TicketStatus.DONE && ticket.technicianId) {
      throw new AppError(
        "Cannot delete a ticket with an active technician assignment. Close the ticket first.",
        400,
      );
    }

    await ticketRepository.delete(id);

    void AuditService.log({
      action: AuditAction.TICKET_DELETED,
      entityType: "Ticket",
      entityId: id,
      actorName: actor.name,
      actorType: resolveActorType(actor),
      ticketId: id,
      detail: { deleted: true, ticketNo: ticket.ticketNo },
      ipAddress: ip,
    }).catch((err) => console.error("[audit] deleteTicket failed:", err));
  }
}

export default new TicketService();
