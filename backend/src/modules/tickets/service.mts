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
import { deleteProofFiles } from "@/middlewares/upload.mts";
import AuditService from "@/utils/audit.service.mts";
import MailService from "@/utils/mailer.mts";
import { customerContactPhone } from "../customer/contact.mts";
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
import {
  resolveBranchFilter,
  resolveCreateBranchId,
  assertUserCanAccessBranch,
  assertActorCanAccessCustomer,
} from "@/lib/branch-scope.mts";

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
  if (actor.role !== "TECHNICIAN") return;

  // Check new TicketAssignment table
  const hasAssignmentAccess = ticket.ticketAssignments.some(
    (assignment) => assignment.technicianId === actor.id,
  );

  // Temporary fallback: allow legacy technicianId during migration
  const hasLegacyAccess = ticket.technicianId === actor.id;

  if (!hasAssignmentAccess && !hasLegacyAccess) {
    throw new AppError("You do not have access to this ticket", 403);
  }
}

function resolveActorType(actor: JWTPayload): ActorType {
  return actor.role === "TECHNICIAN" ? ActorType.TECHNICIAN : ActorType.USER;
}

function sanitizeTicketForRole(ticket: ITicket, actor: JWTPayload): ITicket {
  if (actor.role !== "TECHNICIAN") return ticket;

  return {
    ...ticket,
    customer: {
      id: ticket.customer.id,
      companyName: ticket.customer.companyName,
      gmapLink: ticket.customer.gmapLink,
    } as ITicket["customer"],
  };
}

function sanitizePaginatedTicketsForRole(
  result: PaginatedTickets,
  actor: JWTPayload,
): PaginatedTickets {
  if (actor.role !== "TECHNICIAN") return result;

  return {
    ...result,
    data: result.data.map((ticket) => sanitizeTicketForRole(ticket, actor)),
  };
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
    if (!ticket.branchId) {
      throw new AppError("Ticket has no branch assigned", 500);
    }
    await assertUserCanAccessBranch(actor, ticket.branchId);
    return ticket;
  }

  // ─── Create ──────────────────────────────────────────────────────────────────
  async createTicket(
    dto: CreateTicketDtoType,
    actor: JWTPayload,
    ip?: string,
  ): Promise<ITicket> {
    // ── 1. Validate customer (branch-scoped) ──────────────────────────────────
    const customerRow = await assertActorCanAccessCustomer(
      actor,
      dto.customerId,
    );
    const customer = await prisma.customer.findFirst({
      where: { id: customerRow.id, isActive: true },
      select: {
        id: true,
        companyName: true,
        pocName: true,
        pocPhone: true,
        secondaryPocPhone: true,
        pocEmail: true,
        homeBranchId: true,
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

    if (!dto.issueBrief?.trim()) {
      throw new AppError("issueBrief is required", 422);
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

    // ── 5. Validate technician(s) (if provided) ───────────────────────────────
    const isTech = actor.role === Role.TECHNICIAN;
    const technicianId = isTech ? actor.id : (dto.technicianId ?? null);
    const assignedById = technicianId && !isTech ? actor.id : null;

    // Collect all technician IDs to assign
    const techsToAssign = new Set<string>();
    if (technicianId) techsToAssign.add(technicianId);
    if (dto.technicianIds && dto.technicianIds.length > 0) {
      dto.technicianIds.forEach((id) => techsToAssign.add(id));
    }

    // ── 6. Auto-resolve warranty link from serial number ──────────────────────
    const { warrantyId, warrantyLinkStatus } = await resolveWarrantyLink(
      customer.id,
      dto.serialNumber,
    );

    const branchId = await resolveCreateBranchId(
      actor,
      dto.branchId ?? customer.homeBranchId,
    );

    // Validate technicians exist, are active, and belong to the ticket branch
    if (!isTech && techsToAssign.size > 0) {
      const validTechs = await prisma.technician.findMany({
        where: { id: { in: Array.from(techsToAssign) }, isActive: true },
        select: {
          id: true,
          fullName: true,
          technicianBranches: { select: { branchId: true } },
        },
      });
      const foundIds = new Set(validTechs.map((t) => t.id));
      const missingIds = Array.from(techsToAssign).filter(
        (id) => !foundIds.has(id),
      );
      if (missingIds.length > 0) {
        throw new AppError(
          `Technician(s) not found or inactive: ${missingIds.join(", ")}`,
          404,
        );
      }
      const outOfBranch = validTechs.filter(
        (tech) =>
          !tech.technicianBranches.some((tb) => tb.branchId === branchId),
      );
      if (outOfBranch.length > 0) {
        throw new AppError(
          `Technician(s) not assigned to this ticket's branch: ${outOfBranch
            .map((t) => t.fullName)
            .join(", ")}`,
          403,
        );
      }
    }

    // ── 7. Create ticket + initial status history in one transaction ──────────
    const ticket = await prisma.$transaction(
      async (tx) => {
        const ticketNo = await generateTicketNo(tx);

        const createdRaw = await tx.ticket.create({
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
            branchId,
            // Legacy `technicianId` is intentionally not set here.
            // Assignments are persisted in `ticketAssignment` table.
            createdByUserId: isTech ? null : actor.id,
            createdByTechId: isTech ? actor.id : null,
          },
        });

        // Create TicketAssignment for all assigned technicians
        if (techsToAssign.size > 0) {
          await tx.ticketAssignment.createMany({
            data: Array.from(techsToAssign).map((techId) => ({
              ticketId: createdRaw.id,
              technicianId: techId,
              assignedById,
            })),
          });
        }

        await tx.ticketStatusHistory.create({
          data: {
            ticketId: createdRaw.id,
            fromStatus: null,
            toStatus: TicketStatus.PENDING,
            actorId: actor.id,
            actorName: actor.name,
            actorType: resolveActorType(actor),
            note: "Ticket created",
          },
        });

        // Re-fetch to include ticketAssignments and related selects
        const created = await tx.ticket.findUnique({
          where: { id: createdRaw.id },
          include: ticketRepository.include,
        });

        return created;
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );
    // Ensure ticket was created
    if (!ticket) throw new AppError("Ticket creation failed", 500);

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

    if (techsToAssign.size > 0) {
      void Promise.all(
        Array.from(techsToAssign).map((techId) =>
          sendTechNotification(techId, {
            type: NotificationType.TECHNICIAN_ASSIGNED,
            title: "New Ticket Assigned",
            body: `Ticket ${ticket.ticketNo} — "${ticket.issueBrief}" has been assigned to you.`,
            entityType: "Ticket",
            entityId: ticket.id,
          }).catch((err) =>
            console.error(`[notify] createTicket tech ${techId} failed:`, err),
          ),
        ),
      ).catch((err) =>
        console.error("[notify] createTicket tech batch failed:", err),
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
      pocPhone: customerContactPhone(customer) ?? "",
    }).catch((err) =>
      console.error("[mail] createTicket customer failed:", err),
    );

    const technicianIds = Array.from(techsToAssign);

    for (const techId of technicianIds) {
      try {
        const technician = await prisma.technician.findUnique({
          where: { id: techId },
          select: {
            email: true,
            fullName: true,
          },
        });

        if (!technician?.email) {
          console.error(`[mail] technician ${techId} has no email`);
          continue;
        }

        void MailService.sendTechnicianAssigned([technician.email], {
          ticketNo: ticket.ticketNo,
          issueBrief: ticket.issueBrief,
          companyName: customer.companyName,
          serviceName: category.name,
          technicianName: technician.fullName,
        }).catch((err) =>
          console.error(
            `[mail] createTicket sendTechnicianAssigned failed for ${technician.email}:`,
            err,
          ),
        );

        console.log(`[mail] sent to ${technician.email}`);
      } catch (err) {
        console.error(`[mail] technician ${techId} failed:`, err);
      }
    }

    return sanitizeTicketForRole(ticket as unknown as ITicket, actor);
  }

  // ─── Get all ─────────────────────────────────────────────────────────────────
  async getAllTickets(
    query: TicketListQueryDtoType,
    actor: JWTPayload,
  ): Promise<PaginatedTickets> {
    const branchFilter = await resolveBranchFilter(actor, query.branchId);
    const result = await ticketRepository.findAll({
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
      ...("branchId" in branchFilter ? { branchId: branchFilter.branchId } : {}),
    });

    return sanitizePaginatedTicketsForRole(result, actor);
  }

  // ─── Get by id ───────────────────────────────────────────────────────────────
  async getTicketById(id: string, actor: JWTPayload): Promise<ITicket> {
    const ticket = await this.fetchAndAuthorize(id, actor);
    return sanitizeTicketForRole(ticket, actor);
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
    const ticket = await this.fetchAndAuthorize(id, actor);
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

    return sanitizeTicketForRole(updated as unknown as ITicket, actor);
  }

  // ─── Assign technician ───────────────────────────────────────────────────────
  async assignTechnician(
    id: string,
    dto: AssignTechnicianDtoType,
    actor: JWTPayload,
    ip?: string,
  ): Promise<ITicket> {
    const ticket = await this.fetchAndAuthorize(id, actor);
    if (ticket.status === TicketStatus.DONE)
      throw new AppError("Cannot assign technician to a closed ticket", 422);

    // Determine which technician IDs to assign
    const techIds =
      dto.technicianIds && dto.technicianIds.length > 0
        ? dto.technicianIds
        : dto.technicianId
          ? [dto.technicianId]
          : [];

    if (techIds.length === 0) {
      throw new AppError("At least one technician must be assigned", 422);
    }

    // Get existing technician IDs to avoid duplicates
    const existingTechIds = new Set(
      ticket.ticketAssignments.map((a) => a.technicianId),
    );

    // Filter to only NEW technicians (not already assigned)
    const newTechIds = techIds.filter((id) => !existingTechIds.has(id));

    if (newTechIds.length === 0) {
      throw new AppError("All provided technicians are already assigned", 422);
    }

    // Validate all NEW technicians exist and belong to the ticket's branch
    const newTechs = await prisma.technician.findMany({
      where: { id: { in: newTechIds }, isActive: true },
      select: {
        id: true,
        fullName: true,
        email: true,
        technicianBranches: { select: { branchId: true } },
      },
    });
    if (newTechs.length !== newTechIds.length) {
      throw new AppError("One or more technicians not found or inactive", 404);
    }

    const outOfBranch = newTechs.filter(
      (tech) =>
        !tech.technicianBranches.some((tb) => tb.branchId === ticket.branchId),
    );
    if (outOfBranch.length > 0) {
      throw new AppError(
        `Technician(s) not assigned to this ticket's branch: ${outOfBranch
          .map((t) => t.fullName)
          .join(", ")}`,
        403,
      );
    }

    const updated = await prisma.$transaction(async (tx) => {
      // Create assignments ONLY for new technicians (keep existing ones)
      await tx.ticketAssignment.createMany({
        data: newTechIds.map((techId) => ({
          ticketId: id,
          technicianId: techId,
          assignedById: actor.id,
        })),
      });

      // Update legacy ticket field (for backwards compatibility)
      const result = await tx.ticket.update({
        where: { id },
        data: { assignedById: actor.id },
        include: ticketRepository.include,
      });

      const newTechNames = newTechs.map((t) => t.fullName).join(", ");
      await tx.ticketStatusHistory.create({
        data: {
          ticketId: id,
          fromStatus: ticket.status,
          toStatus: ticket.status,
          actorId: actor.id,
          actorName: actor.name,
          actorType: resolveActorType(actor),
          note: `New technician(s) "${newTechNames}" added to ticket`,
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
        newTechnicianIds: newTechIds,
        newTechnicianNames: newTechs.map((t) => t.fullName),
        existingTechnicianCount: ticket.ticketAssignments.length,
      },
      ipAddress: ip,
    }).catch((err) => console.error("[audit] assignTechnician failed:", err));

    // Send notifications to newly assigned technicians
    void Promise.all(
      newTechIds.map((techId) =>
        sendTechNotification(techId, {
          type: NotificationType.TECHNICIAN_ASSIGNED,
          title: "New Ticket Assigned",
          body: `Ticket ${updated.ticketNo} — "${updated.issueBrief}" has been assigned to you.`,
          entityType: "Ticket",
          entityId: id,
        }).catch((err) =>
          console.error("[notify] assignTechnician tech failed:", err),
        ),
      ),
    ).catch((err) =>
      console.error("[notify] assignTechnician tech batch failed:", err),
    );

    // Customer email — technician added
    const techNames = newTechs.map((t) => t.fullName).join(", ");
    void MailService.sendTechnicianAssigned([ticket.customer.pocEmail], {
      ticketNo: ticket.ticketNo,
      issueBrief: ticket.issueBrief,
      companyName: ticket.customer.companyName,
      serviceName: ticket.productCategory.name,
      technicianName: techNames,
      isReassignment: false,
    }).catch((err) =>
      console.error("[mail] assignTechnician customer failed:", err),
    );

    // Technician email — ticket assigned to them
    const techEmails = newTechs.map((t) => t.email).filter(Boolean);
    if (techEmails.length > 0) {
      void MailService.sendTechnicianAssigned(techEmails, {
        ticketNo: ticket.ticketNo,
        issueBrief: ticket.issueBrief,
        companyName: ticket.customer.companyName,
        serviceName: ticket.productCategory.name,
        technicianName: "You",
        isReassignment: false,
      }).catch((err) =>
        console.error("[mail] assignTechnician technician failed:", err),
      );
    }

    return sanitizeTicketForRole(updated as unknown as ITicket, actor);
  }

  // ─── Remove technician ───────────────────────────────────────────────────────
  async removeTechnician(
    id: string,
    dto: AssignTechnicianDtoType,
    actor: JWTPayload,
    ip?: string,
  ): Promise<ITicket> {
    const ticket = await this.fetchAndAuthorize(id, actor);
    if (ticket.status === TicketStatus.DONE)
      throw new AppError("Cannot remove technician from a closed ticket", 422);

    // Determine which technician IDs to remove
    const techIdsToRemove =
      dto.technicianIds && dto.technicianIds.length > 0
        ? dto.technicianIds
        : dto.technicianId
          ? [dto.technicianId]
          : [];

    if (techIdsToRemove.length === 0) {
      throw new AppError("At least one technician must be specified", 422);
    }

    // Validate all technicians being removed are actually assigned
    const assignmentIds = ticket.ticketAssignments
      .filter((a) => techIdsToRemove.includes(a.technicianId))
      .map((a) => a.id);

    if (assignmentIds.length === 0) {
      throw new AppError("None of the specified technicians are assigned", 404);
    }

    // Prevent removing all technicians — keep at least one
    if (assignmentIds.length >= ticket.ticketAssignments.length) {
      throw new AppError(
        "Cannot remove all technicians from a ticket. Keep at least one assigned.",
        422,
      );
    }

    const removedTechs = await prisma.technician.findMany({
      where: { id: { in: techIdsToRemove } },
      select: { id: true, fullName: true, email: true },
    });

    const updated = await prisma.$transaction(async (tx) => {
      // Delete only the specified assignments
      await tx.ticketAssignment.deleteMany({
        where: { id: { in: assignmentIds } },
      });

      // Re-fetch and return
      const result = await tx.ticket.update({
        where: { id },
        data: { assignedById: actor.id },
        include: ticketRepository.include,
      });

      const removedTechNames = removedTechs.map((t) => t.fullName).join(", ");
      await tx.ticketStatusHistory.create({
        data: {
          ticketId: id,
          fromStatus: ticket.status,
          toStatus: ticket.status,
          actorId: actor.id,
          actorName: actor.name,
          actorType: resolveActorType(actor),
          note: `Technician(s) "${removedTechNames}" removed from ticket`,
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
        removedTechnicianIds: techIdsToRemove,
        removedTechnicianNames: removedTechs.map((t) => t.fullName),
      },
      ipAddress: ip,
    }).catch((err) => console.error("[audit] removeTechnician failed:", err));

    // Send notification to removed technicians
    void Promise.all(
      techIdsToRemove.map((techId) =>
        sendTechNotification(techId, {
          type: NotificationType.TECHNICIAN_ASSIGNED,
          title: "Removed from Ticket",
          body: `You have been removed from Ticket ${updated.ticketNo} — "${updated.issueBrief}".`,
          entityType: "Ticket",
          entityId: id,
        }).catch((err) =>
          console.error("[notify] removeTechnician tech failed:", err),
        ),
      ),
    ).catch((err) =>
      console.error("[notify] removeTechnician tech batch failed:", err),
    );

    // Customer email — technician removed
    const techNames = removedTechs.map((t) => t.fullName).join(", ");
    void MailService.sendTechnicianAssigned([ticket.customer.pocEmail], {
      ticketNo: ticket.ticketNo,
      issueBrief: ticket.issueBrief,
      companyName: ticket.customer.companyName,
      serviceName: ticket.productCategory.name,
      technicianName: techNames,
      isReassignment: false,
    }).catch((err) =>
      console.error("[mail] removeTechnician customer failed:", err),
    );

    // Technician email — removed from ticket
    const techEmails = removedTechs.map((t) => t.email).filter(Boolean);
    if (techEmails.length > 0) {
      void MailService.sendTechnicianAssigned(techEmails, {
        ticketNo: ticket.ticketNo,
        issueBrief: ticket.issueBrief,
        companyName: ticket.customer.companyName,
        serviceName: ticket.productCategory.name,
        technicianName: "You have been removed",
        isReassignment: false,
      }).catch((err) =>
        console.error("[mail] removeTechnician technician failed:", err),
      );
    }

    return sanitizeTicketForRole(updated as unknown as ITicket, actor);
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

    // Enforce technician must provide at least one proof photo when closing
    const finalProofs = merged ?? [];
    if (
      actor.role === Role.TECHNICIAN &&
      (!finalProofs || finalProofs.length === 0)
    ) {
      throw new AppError(
        "Technician must upload at least one proof photo before closing the ticket",
        422,
      );
    }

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

    return sanitizeTicketForRole(updated as ITicket, actor);
  }

  // ─── Delete (system admin only) ──────────────────────────────────────────────
  async deleteTicket(
    id: string,
    actor: JWTPayload,
    ip?: string,
  ): Promise<void> {
    if (!actor.isSystemAdmin) {
      throw new AppError("Only system admin can delete tickets", 403);
    }

    const ticket = await ticketRepository.findById(id);
    if (!ticket) throw new AppError("Ticket not found", 404);

    // Delete proof photo files from disk before deleting the ticket record
    if (ticket.proofPhotoUrls?.length > 0) {
      deleteProofFiles(ticket.proofPhotoUrls);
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

  // ─── Export tickets ──────────────────────────────────────────────────────────
  async exportAllTickets(
    query: Omit<TicketListQueryDtoType, "page" | "limit">,
    actor: JWTPayload,
  ): Promise<ITicket[]> {
    const q = query as any;
    const branchFilter = await resolveBranchFilter(actor, q.branchId);

    const result = await prisma.ticket.findMany({
      where: {
        ...(actor.role === "TECHNICIAN" && {
          ticketAssignments: { some: { technicianId: actor.id } },
        }),
        ...(actor.role !== "TECHNICIAN" &&
          q.technicianId && {
            ticketAssignments: { some: { technicianId: q.technicianId } },
          }),
        ...(q.status && { status: q.status }),
        ...(q.priority && { priority: q.priority }),
        ...(q.productCategoryId && { productCategoryId: q.productCategoryId }),
        ...(q.jobTypeId && { jobTypeId: q.jobTypeId }),
        ...(q.search && {
          OR: [
            { ticketNo: { contains: q.search, mode: "insensitive" } },
            {
              customer: {
                companyName: { contains: q.search, mode: "insensitive" },
              },
            },
            {
              customer: {
                pocEmail: { contains: q.search, mode: "insensitive" },
              },
            },
            { issueBrief: { contains: q.search, mode: "insensitive" } },
          ],
        }),
        ...((q.fromDate || q.toDate) && {
          createdAt: {
            ...(q.fromDate && { gte: q.fromDate }),
            ...(q.toDate && { lte: q.toDate }),
          },
        }),
        ...("branchId" in branchFilter ? { branchId: branchFilter.branchId } : {}),
      },
      include: {
        customer: {
          select: {
            id: true,
            companyName: true,
            pocName: true,
            pocPhone: true,
            pocEmail: true,
            gmapLink: true,
            category: true,
          },
        },
        productCategory: { select: { id: true, name: true } },
        issueType: { select: { id: true, name: true } },
        jobType: { select: { id: true, name: true, isOther: true } },
        warranty: {
          select: { id: true, warrantyNo: true, status: true, expiresAt: true },
        },
        technician: { select: { id: true, techId: true, fullName: true } },
        ticketAssignments: {
          select: {
            id: true,
            ticketId: true,
            technicianId: true,
            technician: {
              select: { id: true, techId: true, fullName: true, email: true },
            },
            assignedById: true,
            assignedBy: { select: { id: true, name: true } },
            assignedAt: true,
          },
        },
        createdByUser: { select: { id: true, name: true } },
        createdByTech: { select: { id: true, techId: true, fullName: true } },
        assignedBy: { select: { id: true, name: true } },
      },
      orderBy: { createdAt: "desc" },
    });

    return sanitizePaginatedTicketsForRole(
      {
        data: result as ITicket[],
        meta: {
          total: result.length,
          page: 1,
          limit: result.length,
          totalPages: 1,
        },
      },
      actor,
    ).data;
  }
}

export default new TicketService();
