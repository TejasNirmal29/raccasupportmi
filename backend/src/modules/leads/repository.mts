// src/modules/leads/repository.mts

import { prisma } from "@/lib/prisma.mts";
import type { Prisma } from "@prisma/client.ts";
import type { ILead, ILeadCampaign, PaginatedLeads } from "./interface.mts";

export const leadInclude = {
  campaign: { select: { id: true, slug: true, name: true } },
  branch: { select: { id: true, name: true, code: true } },
  assigneeUser: { select: { id: true, name: true } },
  assigneeTech: { select: { id: true, fullName: true, techId: true } },
  createdByUser: { select: { id: true, name: true } },
  createdByTech: { select: { id: true, fullName: true, techId: true } },
} satisfies Prisma.LeadInclude;

type LeadRow = Prisma.LeadGetPayload<{ include: typeof leadInclude }>;

export function mapLead(row: LeadRow): ILead {
  return {
    id: row.id,
    companyName: row.companyName,
    contactName: row.contactName,
    email: row.email,
    phone: row.phone,
    city: row.city,
    address: row.address,
    notes: row.notes,
    platform: row.platform,
    campaignId: row.campaignId,
    utmSource: row.utmSource,
    utmMedium: row.utmMedium,
    utmCampaign: row.utmCampaign,
    utmContent: row.utmContent,
    utmTerm: row.utmTerm,
    status: row.status,
    branchId: row.branchId,
    assigneeUserId: row.assigneeUserId,
    assigneeTechId: row.assigneeTechId,
    createdByUserId: row.createdByUserId,
    createdByTechId: row.createdByTechId,
    convertedCustomerId: row.convertedCustomerId,
    isDeleted: row.isDeleted,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    campaign: row.campaign,
    branch: row.branch,
    assigneeUser: row.assigneeUser,
    assigneeTech: row.assigneeTech,
    createdByUser: row.createdByUser,
    createdByTech: row.createdByTech,
  };
}

export function mapCampaign(
  row: Prisma.LeadCampaignGetPayload<{
    include: {
      branch: { select: { id: true; name: true; code: true } };
      _count: { select: { leads: true } };
    };
  }>,
): ILeadCampaign {
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    isActive: row.isActive,
    branchId: row.branchId,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    branch: row.branch,
    _count: row._count,
  };
}

class LeadRepository {
  async findById(id: string): Promise<ILead | null> {
    const row = await prisma.lead.findFirst({
      where: { id, isDeleted: false },
      include: leadInclude,
    });
    return row ? mapLead(row) : null;
  }

  async findAll(
    where: Prisma.LeadWhereInput,
    page = 1,
    limit = 25,
  ): Promise<PaginatedLeads> {
    const safePage = Math.max(1, page);
    const safeLimit = Math.max(1, Math.min(100, limit));
    const [total, rows] = await Promise.all([
      prisma.lead.count({ where }),
      prisma.lead.findMany({
        where,
        include: leadInclude,
        orderBy: { createdAt: "desc" },
        skip: (safePage - 1) * safeLimit,
        take: safeLimit,
      }),
    ]);
    return {
      data: rows.map(mapLead),
      total,
      page: safePage,
      limit: safeLimit,
      totalPages: Math.max(1, Math.ceil(total / safeLimit)),
    };
  }
}

export default new LeadRepository();
