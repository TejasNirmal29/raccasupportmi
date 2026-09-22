// src/modules/leads/service.mts

import {
  LeadPlatform,
  LeadStatus,
  Prisma,
  Role,
} from "@prisma/client.ts";
import fs from "node:fs/promises";
import mime from "mime-types";
import { prisma } from "@/lib/prisma.mts";
import { AppError } from "@/middlewares/error.middleware.mts";
import { resolveBrandingAbsolutePath } from "@/modules/quotations/branding-upload.mts";
import type { JWTPayload } from "@/lib/jwt.mts";
import {
  assertUserCanAccessBranch,
  canViewAllBranches,
  getActorBranchIds,
  getDefaultBranchId,
  resolveBranchFilter,
  resolveCreateBranchId,
  type BranchFilter,
} from "@/lib/branch-scope.mts";
import { dualCreatorFields } from "@/utils/actor-creator.mts";
import leadRepository, { mapCampaign, mapLead, leadInclude } from "./repository.mts";
import type { ILead, ILeadCampaign, PaginatedLeads } from "./interface.mts";
import type {
  AssignLeadDtoType,
  CampaignListQueryDtoType,
  CreateCampaignDtoType,
  CreateLeadDtoType,
  LeadListQueryDtoType,
  PublicSubmitLeadDtoType,
  UpdateCampaignDtoType,
  UpdateLeadDtoType,
} from "./dto.mts";
import {
  PLATFORM_LABELS,
  platformFromSlug,
  slugFromPlatform,
} from "./platform.mts";

function assigneeFields(
  assigneeType?: "USER" | "TECHNICIAN",
  assigneeId?: string,
): { assigneeUserId: string | null; assigneeTechId: string | null } {
  if (!assigneeType || !assigneeId) {
    return { assigneeUserId: null, assigneeTechId: null };
  }
  if (assigneeType === "USER") {
    return { assigneeUserId: assigneeId, assigneeTechId: null };
  }
  return { assigneeUserId: null, assigneeTechId: assigneeId };
}

/** Branch-scoped lists still include global/inbound leads (null branchId). */
function branchScopeWhere(filter: BranchFilter): Prisma.LeadWhereInput | undefined {
  if (!("branchId" in filter)) return undefined;
  return {
    OR: [{ branchId: null }, { branchId: filter.branchId }],
  };
}

function campaignBranchScopeWhere(
  filter: BranchFilter,
): Prisma.LeadCampaignWhereInput | undefined {
  if (!("branchId" in filter)) return undefined;
  return {
    OR: [{ branchId: null }, { branchId: filter.branchId }],
  };
}

async function assertAssigneeExists(
  assigneeType: "USER" | "TECHNICIAN",
  assigneeId: string,
) {
  if (assigneeType === "USER") {
    const user = await prisma.user.findFirst({
      where: { id: assigneeId, role: Role.SUPER_ADMIN, isActive: true },
      select: { id: true },
    });
    if (!user) throw new AppError("Assignee user not found or inactive", 404);
    return;
  }
  const tech = await prisma.technician.findFirst({
    where: { id: assigneeId, isActive: true },
    select: { id: true },
  });
  if (!tech) throw new AppError("Assignee technician not found or inactive", 404);
}

class LeadService {
  private async ensureLeadAccess(
    lead: ILead,
    actor: JWTPayload,
  ): Promise<void> {
    if (actor.role === "TECHNICIAN") {
      // Technicians only see leads assigned to them or created by them.
      // Unassigned inbound pool is admin/super-admin only (assign from CRM).
      const mine =
        lead.assigneeTechId === actor.id ||
        lead.createdByTechId === actor.id;
      if (!mine) throw new AppError("Lead not found", 404);
      return;
    }
    if (lead.branchId) {
      await assertUserCanAccessBranch(actor, lead.branchId);
    }
  }

  async getPublicForm(campaignSlug: string, platformSlug: string) {
    const platform = platformFromSlug(platformSlug);
    if (!platform) {
      throw new AppError("Unknown platform", 404);
    }
    const campaign = await prisma.leadCampaign.findFirst({
      where: { slug: campaignSlug, isActive: true },
      select: { id: true, slug: true, name: true },
    });
    if (!campaign) throw new AppError("Campaign not found or inactive", 404);
    const settings = await prisma.quotationSettings.findUnique({
      where: { id: "default" },
      select: {
        letterheadPath: true,
        headerBannerPath: true,
      },
    });
    const storedPath = settings?.letterheadPath || settings?.headerBannerPath;
    const absoluteBrandingPath = resolveBrandingAbsolutePath(storedPath);
    let brandingDataUrl: string | null = null;
    if (absoluteBrandingPath) {
      try {
        const [stat, buffer] = await Promise.all([
          fs.stat(absoluteBrandingPath),
          fs.readFile(absoluteBrandingPath),
        ]);
        if (stat.isFile() && stat.size <= 2 * 1024 * 1024) {
          const contentType = mime.lookup(absoluteBrandingPath) || "image/png";
          brandingDataUrl = `data:${contentType};base64,${buffer.toString("base64")}`;
        }
      } catch {
        brandingDataUrl = null;
      }
    }

    return {
      campaign,
      platform,
      platformSlug: slugFromPlatform(platform),
      platformLabel: PLATFORM_LABELS[platform],
      brandingDataUrl,
    };
  }

  async submitPublic(
    campaignSlug: string,
    platformSlug: string,
    dto: PublicSubmitLeadDtoType,
  ): Promise<{ id: string }> {
    // Honeypot: pretend success so bots don't retry
    if (dto.website?.trim()) {
      return { id: "ok" };
    }

    const platform = platformFromSlug(platformSlug);
    if (!platform) {
      throw new AppError("Unknown platform", 404);
    }
    const campaign = await prisma.leadCampaign.findFirst({
      where: { slug: campaignSlug, isActive: true },
      select: { id: true, branchId: true },
    });
    if (!campaign) throw new AppError("Campaign not found or inactive", 404);

    const branchId = campaign.branchId ?? (await getDefaultBranchId());

    const row = await prisma.lead.create({
      data: {
        companyName: dto.companyName,
        contactName: dto.contactName,
        email: dto.email,
        phone: dto.phone,
        city: dto.city,
        address: dto.address,
        notes: dto.notes,
        platform,
        campaignId: campaign.id,
        branchId,
        status: LeadStatus.NEW,
        utmSource: dto.utmSource,
        utmMedium: dto.utmMedium,
        utmCampaign: dto.utmCampaign,
        utmContent: dto.utmContent,
        utmTerm: dto.utmTerm,
      },
      select: { id: true },
    });
    return row;
  }

  async list(
    query: LeadListQueryDtoType,
    actor: JWTPayload,
  ): Promise<PaginatedLeads> {
    const branchFilter = await resolveBranchFilter(actor, query.branchId);
    const and: Prisma.LeadWhereInput[] = [];
    const branchWhere = branchScopeWhere(branchFilter);
    if (branchWhere) and.push(branchWhere);

    const where: Prisma.LeadWhereInput = {
      isDeleted: false,
      ...(query.status ? { status: query.status } : {}),
      ...(query.platform ? { platform: query.platform } : {}),
      ...(query.campaignId ? { campaignId: query.campaignId } : {}),
    };

    // Techs: assigned to me or created by me (no unassigned pool)
    if (actor.role === "TECHNICIAN") {
      and.push({
        OR: [
          { assigneeTechId: actor.id },
          { createdByTechId: actor.id },
        ],
      });
    }

    if (query.assigneeType && query.assigneeId) {
      if (query.assigneeType === "USER") {
        where.assigneeUserId = query.assigneeId;
      } else {
        where.assigneeTechId = query.assigneeId;
      }
    }

    if (query.search?.trim()) {
      const q = query.search.trim();
      and.push({
        OR: [
          { companyName: { contains: q, mode: "insensitive" } },
          { contactName: { contains: q, mode: "insensitive" } },
          { email: { contains: q, mode: "insensitive" } },
          { phone: { contains: q, mode: "insensitive" } },
          { city: { contains: q, mode: "insensitive" } },
        ],
      });
    }

    if (and.length) where.AND = and;

    return leadRepository.findAll(where, query.page, query.limit);
  }

  async getById(id: string, actor: JWTPayload): Promise<ILead> {
    const lead = await leadRepository.findById(id);
    if (!lead) throw new AppError("Lead not found", 404);
    await this.ensureLeadAccess(lead, actor);
    return lead;
  }

  async create(dto: CreateLeadDtoType, actor: JWTPayload): Promise<ILead> {
    if (dto.assigneeType && dto.assigneeId) {
      await assertAssigneeExists(dto.assigneeType, dto.assigneeId);
    }
    if (dto.campaignId) {
      const campaign = await prisma.leadCampaign.findFirst({
        where: { id: dto.campaignId, isActive: true },
        select: { id: true },
      });
      if (!campaign) throw new AppError("Campaign not found", 404);
    }

    const branchId = await resolveCreateBranchId(actor, dto.branchId);

    const assignees = assigneeFields(dto.assigneeType, dto.assigneeId);
    const row = await prisma.lead.create({
      data: {
        companyName: dto.companyName,
        contactName: dto.contactName,
        email: dto.email,
        phone: dto.phone,
        city: dto.city,
        address: dto.address ?? null,
        notes: dto.notes ?? null,
        platform: LeadPlatform.MANUAL,
        campaignId: dto.campaignId ?? null,
        branchId,
        status: dto.status ?? LeadStatus.NEW,
        ...assignees,
        ...dualCreatorFields(actor),
      },
      include: leadInclude,
    });
    return mapLead(row);
  }

  async update(
    id: string,
    dto: UpdateLeadDtoType,
    actor: JWTPayload,
  ): Promise<ILead> {
    const existing = await this.getById(id, actor);
    if (dto.campaignId) {
      const campaign = await prisma.leadCampaign.findFirst({
        where: { id: dto.campaignId },
        select: { id: true },
      });
      if (!campaign) throw new AppError("Campaign not found", 404);
    }
    if (dto.branchId) {
      await assertUserCanAccessBranch(actor, dto.branchId);
    }

    const row = await prisma.lead.update({
      where: { id: existing.id },
      data: {
        ...(dto.companyName !== undefined && { companyName: dto.companyName }),
        ...(dto.contactName !== undefined && { contactName: dto.contactName }),
        ...(dto.email !== undefined && { email: dto.email }),
        ...(dto.phone !== undefined && { phone: dto.phone }),
        ...(dto.city !== undefined && { city: dto.city }),
        ...(dto.address !== undefined && { address: dto.address }),
        ...(dto.notes !== undefined && { notes: dto.notes }),
        ...(dto.campaignId !== undefined && { campaignId: dto.campaignId }),
        ...(dto.branchId !== undefined && { branchId: dto.branchId }),
        ...(dto.status !== undefined && { status: dto.status }),
      },
      include: leadInclude,
    });
    return mapLead(row);
  }

  async assign(
    id: string,
    dto: AssignLeadDtoType,
    actor: JWTPayload,
  ): Promise<ILead> {
    const existing = await this.getById(id, actor);
    if (actor.role === "TECHNICIAN") {
      if (dto.assigneeType !== "TECHNICIAN" || dto.assigneeId !== actor.id) {
        throw new AppError("Technicians may only assign leads to themselves", 403);
      }
    }
    let fields: { assigneeUserId: string | null; assigneeTechId: string | null };
    if (!dto.assigneeType || !dto.assigneeId) {
      fields = { assigneeUserId: null, assigneeTechId: null };
    } else {
      await assertAssigneeExists(dto.assigneeType, dto.assigneeId);
      fields = assigneeFields(dto.assigneeType, dto.assigneeId);
    }
    const row = await prisma.lead.update({
      where: { id: existing.id },
      data: fields,
      include: leadInclude,
    });
    return mapLead(row);
  }

  async softDelete(id: string, actor: JWTPayload): Promise<ILead> {
    const existing = await this.getById(id, actor);
    const row = await prisma.lead.update({
      where: { id: existing.id },
      data: { isDeleted: true, deletedAt: new Date() },
      include: leadInclude,
    });
    return mapLead(row);
  }

  async listCampaigns(
    query: CampaignListQueryDtoType,
    actor: JWTPayload,
  ): Promise<ILeadCampaign[]> {
    const branchFilter = await resolveBranchFilter(actor, undefined);
    const and: Prisma.LeadCampaignWhereInput[] = [];
    const branchWhere = campaignBranchScopeWhere(branchFilter);
    if (branchWhere) and.push(branchWhere);

    if (query.search?.trim()) {
      const q = query.search.trim();
      and.push({
        OR: [
          { name: { contains: q, mode: "insensitive" } },
          { slug: { contains: q, mode: "insensitive" } },
        ],
      });
    }

    const where: Prisma.LeadCampaignWhereInput = {
      ...(query.isActive !== undefined ? { isActive: query.isActive } : {}),
      ...(and.length ? { AND: and } : {}),
    };

    const rows = await prisma.leadCampaign.findMany({
      where,
      include: {
        branch: { select: { id: true, name: true, code: true } },
        _count: { select: { leads: true } },
      },
      orderBy: { createdAt: "desc" },
    });
    return rows.map(mapCampaign);
  }

  async createCampaign(
    dto: CreateCampaignDtoType,
    actor: JWTPayload,
  ): Promise<ILeadCampaign> {
    const exists = await prisma.leadCampaign.findUnique({
      where: { slug: dto.slug },
      select: { id: true },
    });
    if (exists) throw new AppError("Campaign slug already exists", 409);

    let branchId = dto.branchId ?? null;
    if (branchId) {
      await assertUserCanAccessBranch(actor, branchId);
    } else if (!(await canViewAllBranches(actor))) {
      const ids = await getActorBranchIds(actor);
      branchId = ids[0] ?? null;
    }

    const row = await prisma.leadCampaign.create({
      data: {
        name: dto.name,
        slug: dto.slug,
        branchId,
        isActive: dto.isActive ?? true,
      },
      include: {
        branch: { select: { id: true, name: true, code: true } },
        _count: { select: { leads: true } },
      },
    });
    return mapCampaign(row);
  }

  async updateCampaign(
    id: string,
    dto: UpdateCampaignDtoType,
    actor: JWTPayload,
  ): Promise<ILeadCampaign> {
    const existing = await prisma.leadCampaign.findUnique({ where: { id } });
    if (!existing) throw new AppError("Campaign not found", 404);

    const viewAll = await canViewAllBranches(actor);
    if (!viewAll) {
      const ids = await getActorBranchIds(actor);
      // Global campaigns (null branch) are viewable but only editable by view-all users
      if (!existing.branchId || !ids.includes(existing.branchId)) {
        throw new AppError("Campaign not found", 404);
      }
      if (dto.branchId === null) {
        throw new AppError("Cannot move campaign to global scope", 403);
      }
    }

    if (dto.slug && dto.slug !== existing.slug) {
      const clash = await prisma.leadCampaign.findUnique({
        where: { slug: dto.slug },
        select: { id: true },
      });
      if (clash) throw new AppError("Campaign slug already exists", 409);
    }
    if (dto.branchId) {
      await assertUserCanAccessBranch(actor, dto.branchId);
    }
    const row = await prisma.leadCampaign.update({
      where: { id },
      data: {
        ...(dto.name !== undefined && { name: dto.name }),
        ...(dto.slug !== undefined && { slug: dto.slug }),
        ...(dto.branchId !== undefined && { branchId: dto.branchId }),
        ...(dto.isActive !== undefined && { isActive: dto.isActive }),
      },
      include: {
        branch: { select: { id: true, name: true, code: true } },
        _count: { select: { leads: true } },
      },
    });
    return mapCampaign(row);
  }
}

export default new LeadService();
