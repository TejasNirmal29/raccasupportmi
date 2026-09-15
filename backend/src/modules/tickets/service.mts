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
  RemoveTechnicianDtoType,
  UpdateStatusDtoType,
  CloseTicketDtoType,
  TicketListQueryDtoType,
  TicketAssigneeOptionsQueryDtoType,
  PublicCreateTicketDtoType,
} from "./dto.mts";
import type { JWTPayload } from "@/lib/jwt.mts";
import {
  canViewAllBranches,
  resolveBranchFilter,
  resolveCreateBranchId,
  assertUserCanAccessBranch,
  assertActorCanAccessCustomer,
} from "@/lib/branch-scope.mts";
import {
  assignmentDisplayName,
  assertUsersAssignableToBranch,
  searchTicketAssigneeOptions,
  ticketAssignmentSelect,
  type TicketAssigneeOption,
} from "./assignment.mts";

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

async function assertTechniciansAssignableToBranch(
  techIds: string[],
  branchId: string,
) {
  if (techIds.length === 0) return;
  const validTechs = await prisma.technician.findMany({
    where: { id: { in: techIds }, isActive: true },
    select: {
      id: true,
      fullName: true,
      technicianBranches: { select: { branchId: true } },
    },
  });
  const foundIds = new Set(validTechs.map((t) => t.id));
  const missingIds = techIds.filter((id) => !foundIds.has(id));
  if (missingIds.length > 0) {
    throw new AppError(
      `Technician(s) not found or inactive: ${missingIds.join(", ")}`,
      404,
    );
  }
  const outOfBranch = validTechs.filter(
    (tech) => !tech.technicianBranches.some((tb) => tb.branchId === branchId),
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
      if (actor.role === "SUPER_ADMIN" && (await canViewAllBranches(actor))) {
        return ticket;
      }
      throw new AppError("Ticket is awaiting branch assignment", 403);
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

    if (!dto.issueBrief?.trim()) {
      throw new AppError("issueBrief is required", 422);
    }

    // ── 3. Validate technician(s) / Super Admins (if provided) ───────────────
    const isTech = actor.role === Role.TECHNICIAN;
    const technicianId = isTech ? actor.id : (dto.technicianId ?? null);

    // Collect all technician IDs to assign
    const techsToAssign = new Set<string>();
    if (technicianId) techsToAssign.add(technicianId);
    if (dto.technicianIds && dto.technicianIds.length > 0) {
      dto.technicianIds.forEach((id) => techsToAssign.add(id));
    }

    const usersToAssign = new Set<string>();
    if (!isTech) {
      if (dto.userId) usersToAssign.add(dto.userId);
      if (dto.userIds && dto.userIds.length > 0) {
        dto.userIds.forEach((id) => usersToAssign.add(id));
      }
      if (techsToAssign.size === 0 && usersToAssign.size === 0) {
        usersToAssign.add(actor.id);
      }
    }

    const assignedById =
      !isTech && (techsToAssign.size > 0 || usersToAssign.size > 0)
        ? actor.id
        : null;

    // ── 4. Auto-resolve warranty link from serial number ──────────────────────
    const { warrantyId, warrantyLinkStatus } = await resolveWarrantyLink(
      customer.id,
      dto.serialNumber,
    );

    const branchId = await resolveCreateBranchId(
      actor,
      dto.branchId ?? customer.homeBranchId,
    );

    const extraTechIds = isTech
      ? Array.from(techsToAssign).filter((id) => id !== actor.id)
      : Array.from(techsToAssign);
    await assertTechniciansAssignableToBranch(extraTechIds, branchId);
    await assertUsersAssignableToBranch(Array.from(usersToAssign), branchId);

    // ── 5. Create ticket + initial status history in one transaction ──────────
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

        const assignmentRows = [
          ...Array.from(techsToAssign).map((techId) => ({
            ticketId: createdRaw.id,
            technicianId: techId,
            userId: null as string | null,
            assignedById,
          })),
          ...Array.from(usersToAssign).map((userId) => ({
            ticketId: createdRaw.id,
            technicianId: null as string | null,
            userId,
            assignedById,
          })),
        ];
        if (assignmentRows.length > 0) {
          await tx.ticketAssignment.createMany({ data: assignmentRows });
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

    // ── 6. Fire-and-forget: audit + notifications + customer email ────────────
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

    if (usersToAssign.size > 0) {
      void sendAdminNotifications(Array.from(usersToAssign), {
        type: NotificationType.TECHNICIAN_ASSIGNED,
        title: "New Ticket Assigned",
        body: `Ticket ${ticket.ticketNo} — "${ticket.issueBrief}" has been assigned to you.`,
        entityType: "Ticket",
        entityId: ticket.id,
      }).catch((err) =>
        console.error("[notify] createTicket admin assignee failed:", err),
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

  async createPublicTicket(
    slug: string,
    dto: PublicCreateTicketDtoType,
    ip?: string,
  ): Promise<{ ticketNo: string; status: string }> {
    const customer = await prisma.customer.findFirst({
      where: { publicSlug: slug, isActive: true, portalEnabled: true },
      select: {
        id: true,
        companyName: true,
      },
    });
    if (!customer) throw new AppError("Not found", 404);

    const branch = await prisma.branch.findFirst({
      where: { id: dto.branchId, isActive: true },
      select: { id: true },
    });
    if (!branch) throw new AppError("Branch is not available", 422);

    const category = await prisma.productCategory.findUnique({
      where: { id: dto.productCategoryId },
      select: { id: true },
    });
    if (!category) throw new AppError("Product category is not available", 422);

    const ticket = await prisma.$transaction(async (tx) => {
      const ticketNo = await generateTicketNo(tx);
      const created = await tx.ticket.create({
        data: {
          ticketNo,
          source: "CUSTOMER_PORTAL",
          customerId: customer.id,
          secondaryPhone: dto.secondaryPhone ?? null,
          productCategoryId: category.id,
          priority: "NORMAL",
          issueBrief: dto.issueBrief,
          description: dto.description,
          serviceLocation: dto.serviceLocation ?? null,
          branchId: branch.id,
        },
        select: { id: true, ticketNo: true, status: true },
      });
      await tx.ticketStatusHistory.create({
        data: {
          ticketId: created.id,
          fromStatus: null,
          toStatus: TicketStatus.PENDING,
          actorId: customer.id,
          actorName: customer.companyName,
          actorType: "CUSTOMER",
          note: "Ticket created from customer portal",
        },
      });
      return created;
    });

    void AuditService.log({
      action: AuditAction.TICKET_CREATED_BY_CUSTOMER,
      entityType: "Ticket",
      entityId: ticket.id,
      actorName: customer.companyName,
      actorType: ActorType.CUSTOMER,
      ticketId: ticket.id,
      detail: { ticketNo: ticket.ticketNo, customerId: customer.id, priority: "NORMAL" },
      ipAddress: ip,
    }).catch((err) => console.error("[audit] public ticket failed:", err));

    return { ticketNo: ticket.ticketNo, status: ticket.status };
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

    // Track changes for audit
    const changes: Record<string, { from: unknown; to: unknown }> = {};
    const trackable: (keyof UpdateTicketDtoType)[] = [
      "priority",
      "issueBrief",
      "description",
      "serviceLocation",
      "secondaryPhone",
      "serialNumber",
      "otherProduct",
      "branchId",
    ];
    for (const key of trackable) {
      if (dto[key] !== undefined && dto[key] !== (ticket as any)[key]) {
        changes[key] = { from: (ticket as any)[key], to: dto[key] };
      }
    }
    if (dto.branchId !== undefined && dto.branchId !== ticket.branchId) {
      await assertUserCanAccessBranch(actor, dto.branchId);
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
          ...(dto.otherProduct !== undefined && {
            otherProduct: dto.otherProduct,
          }),
          ...(dto.branchId !== undefined && { branchId: dto.branchId }),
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

  // ─── Assignee search (technicians + Super Admins) ───────────────────────────
  async getAssigneeOptions(
    query: TicketAssigneeOptionsQueryDtoType,
    actor: JWTPayload,
  ): Promise<TicketAssigneeOption[]> {
    await assertUserCanAccessBranch(actor, query.branchId);
    return searchTicketAssigneeOptions({
      branchId: query.branchId,
      q: query.q,
      limit: query.limit,
    });
  }

  // ─── Assign technician / Super Admin ─────────────────────────────────────────
  async assignTechnician(
    id: string,
    dto: AssignTechnicianDtoType,
    actor: JWTPayload,
    ip?: string,
  ): Promise<ITicket> {
    const ticket = await this.fetchAndAuthorize(id, actor);
    if (ticket.status === TicketStatus.DONE)
      throw new AppError("Cannot change assignees on a closed ticket", 422);

    const rawTechIds =
      dto.technicianIds && dto.technicianIds.length > 0
        ? dto.technicianIds
        : dto.technicianId
          ? [dto.technicianId]
          : [];
    const rawUserIds =
      dto.userIds && dto.userIds.length > 0
        ? dto.userIds
        : dto.userId
          ? [dto.userId]
          : [];

    if (
      rawTechIds.length !== new Set(rawTechIds).size ||
      rawUserIds.length !== new Set(rawUserIds).size
    ) {
      throw new AppError("Duplicate assignee IDs in request", 422);
    }

    const techIds = rawTechIds;
    const userIds = rawUserIds;

    const existingTechIds = new Set(
      ticket.ticketAssignments
        .map((a) => a.technicianId)
        .filter((tid): tid is string => Boolean(tid)),
    );
    const existingUserIds = new Set(
      ticket.ticketAssignments
        .map((a) => a.userId)
        .filter((uid): uid is string => Boolean(uid)),
    );

    const newTechIds = techIds.filter((tid) => !existingTechIds.has(tid));
    const newUserIds = userIds.filter((uid) => !existingUserIds.has(uid));

    if (newTechIds.length === 0 && newUserIds.length === 0) {
      throw new AppError("All provided people are already assigned", 422);
    }
    if (!ticket.branchId) {
      throw new AppError(
        "Assign a responsible branch before assigning people to this ticket",
        422,
      );
    }

    await assertTechniciansAssignableToBranch(newTechIds, ticket.branchId);
    await assertUsersAssignableToBranch(newUserIds, ticket.branchId);

    const [newTechs, newAdmins] = await Promise.all([
      newTechIds.length
        ? prisma.technician.findMany({
            where: { id: { in: newTechIds } },
            select: { id: true, fullName: true, email: true },
          })
        : Promise.resolve([]),
      newUserIds.length
        ? prisma.user.findMany({
            where: { id: { in: newUserIds } },
            select: { id: true, name: true, email: true },
          })
        : Promise.resolve([]),
    ]);

    const updated = await prisma.$transaction(async (tx) => {
      await tx.ticketAssignment.createMany({
        data: [
          ...newTechIds.map((techId) => ({
            ticketId: id,
            technicianId: techId,
            userId: null,
            assignedById: actor.id,
          })),
          ...newUserIds.map((userId) => ({
            ticketId: id,
            technicianId: null,
            userId,
            assignedById: actor.id,
          })),
        ],
      });

      const result = await tx.ticket.update({
        where: { id },
        data: { assignedById: actor.id },
        include: ticketRepository.include,
      });

      const addedNames = [
        ...newTechs.map((t) => `${t.fullName} (Technician)`),
        ...newAdmins.map((u) => `${u.name} (Super Admin)`),
      ].join(", ");
      await tx.ticketStatusHistory.create({
        data: {
          ticketId: id,
          fromStatus: ticket.status,
          toStatus: ticket.status,
          actorId: actor.id,
          actorName: actor.name,
          actorType: resolveActorType(actor),
          note: `New assignee(s) "${addedNames}" added to ticket`,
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
        newUserIds,
        newUserNames: newAdmins.map((u) => u.name),
        existingAssigneeCount: ticket.ticketAssignments.length,
      },
      ipAddress: ip,
    }).catch((err) => console.error("[audit] assignTechnician failed:", err));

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

    if (newUserIds.length > 0) {
      void sendAdminNotifications(newUserIds, {
        type: NotificationType.TECHNICIAN_ASSIGNED,
        title: "New Ticket Assigned",
        body: `Ticket ${updated.ticketNo} — "${updated.issueBrief}" has been assigned to you.`,
        entityType: "Ticket",
        entityId: id,
      }).catch((err) =>
        console.error("[notify] assignTechnician admin failed:", err),
      );
    }

    const assigneeNames = [
      ...newTechs.map((t) => t.fullName),
      ...newAdmins.map((u) => u.name),
    ].join(", ");
    void MailService.sendTechnicianAssigned([ticket.customer.pocEmail], {
      ticketNo: ticket.ticketNo,
      issueBrief: ticket.issueBrief,
      companyName: ticket.customer.companyName,
      serviceName: ticket.productCategory.name,
      technicianName: assigneeNames,
      isReassignment: false,
    }).catch((err) =>
      console.error("[mail] assignTechnician customer failed:", err),
    );

    const assigneeEmails = [
      ...newTechs.map((t) => t.email),
      ...newAdmins.map((u) => u.email),
    ].filter(Boolean);
    if (assigneeEmails.length > 0) {
      void MailService.sendTechnicianAssigned(assigneeEmails, {
        ticketNo: ticket.ticketNo,
        issueBrief: ticket.issueBrief,
        companyName: ticket.customer.companyName,
        serviceName: ticket.productCategory.name,
        technicianName: "You",
        isReassignment: false,
      }).catch((err) =>
        console.error("[mail] assignTechnician assignee failed:", err),
      );
    }

    return sanitizeTicketForRole(updated as unknown as ITicket, actor);
  }

  // ─── Remove technician / Super Admin ─────────────────────────────────────────
  async removeTechnician(
    id: string,
    dto: RemoveTechnicianDtoType,
    actor: JWTPayload,
    ip?: string,
  ): Promise<ITicket> {
    const ticket = await this.fetchAndAuthorize(id, actor);
    if (ticket.status === TicketStatus.DONE)
      throw new AppError("Cannot change assignees on a closed ticket", 422);

    const techIdsToRemove =
      dto.technicianIds && dto.technicianIds.length > 0
        ? dto.technicianIds
        : dto.technicianId
          ? [dto.technicianId]
          : [];
    const userIdsToRemove =
      dto.userIds && dto.userIds.length > 0
        ? dto.userIds
        : dto.userId
          ? [dto.userId]
          : [];

    const assignmentIds = ticket.ticketAssignments
      .filter(
        (a) =>
          (a.technicianId && techIdsToRemove.includes(a.technicianId)) ||
          (a.userId && userIdsToRemove.includes(a.userId)),
      )
      .map((a) => a.id);

    if (assignmentIds.length === 0) {
      throw new AppError("None of the specified people are assigned", 404);
    }

    if (assignmentIds.length >= ticket.ticketAssignments.length) {
      throw new AppError(
        "Cannot remove all assignees from a ticket. Keep at least one assigned.",
        422,
      );
    }

    const removedRows = ticket.ticketAssignments.filter((a) =>
      assignmentIds.includes(a.id),
    );
    const removedNames = removedRows.map(assignmentDisplayName);

    const updated = await prisma.$transaction(async (tx) => {
      await tx.ticketAssignment.deleteMany({
        where: { id: { in: assignmentIds } },
      });

      const result = await tx.ticket.update({
        where: { id },
        data: { assignedById: actor.id },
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
          note: `Assignee(s) "${removedNames.join(", ")}" removed from ticket`,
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
        removedUserIds: userIdsToRemove,
        removedNames,
      },
      ipAddress: ip,
    }).catch((err) => console.error("[audit] removeTechnician failed:", err));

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

    if (userIdsToRemove.length > 0) {
      void sendAdminNotifications(userIdsToRemove, {
        type: NotificationType.TECHNICIAN_ASSIGNED,
        title: "Removed from Ticket",
        body: `You have been removed from Ticket ${updated.ticketNo} — "${updated.issueBrief}".`,
        entityType: "Ticket",
        entityId: id,
      }).catch((err) =>
        console.error("[notify] removeTechnician admin failed:", err),
      );
    }

    void MailService.sendTechnicianAssigned([ticket.customer.pocEmail], {
      ticketNo: ticket.ticketNo,
      issueBrief: ticket.issueBrief,
      companyName: ticket.customer.companyName,
      serviceName: ticket.productCategory.name,
      technicianName: removedNames.join(", "),
      isReassignment: false,
    }).catch((err) =>
      console.error("[mail] removeTechnician customer failed:", err),
    );

    const removedEmails = removedRows
      .map((a) => a.user?.email || a.technician?.email)
      .filter((email): email is string => Boolean(email));
    if (removedEmails.length > 0) {
      void MailService.sendTechnicianAssigned(removedEmails, {
        ticketNo: ticket.ticketNo,
        issueBrief: ticket.issueBrief,
        companyName: ticket.customer.companyName,
        serviceName: ticket.productCategory.name,
        technicianName: "You have been removed",
        isReassignment: false,
      }).catch((err) =>
        console.error("[mail] removeTechnician assignee failed:", err),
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
        warranty: {
          select: { id: true, warrantyNo: true, status: true, expiresAt: true },
        },
        technician: { select: { id: true, techId: true, fullName: true } },
        ticketAssignments: {
          select: ticketAssignmentSelect,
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
