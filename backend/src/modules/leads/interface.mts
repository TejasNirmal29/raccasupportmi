// src/modules/leads/interface.mts

import type { LeadPlatform, LeadStatus } from "@prisma/client.ts";

export interface ILead {
  id: string;
  companyName: string;
  contactName: string;
  email: string;
  phone: string;
  city: string;
  address: string | null;
  notes: string | null;
  platform: LeadPlatform;
  campaignId: string | null;
  utmSource: string | null;
  utmMedium: string | null;
  utmCampaign: string | null;
  utmContent: string | null;
  utmTerm: string | null;
  status: LeadStatus;
  branchId: string | null;
  assigneeUserId: string | null;
  assigneeTechId: string | null;
  createdByUserId: string | null;
  createdByTechId: string | null;
  convertedCustomerId: string | null;
  isDeleted: boolean;
  createdAt: Date;
  updatedAt: Date;
  campaign?: { id: string; slug: string; name: string } | null;
  branch?: { id: string; name: string; code: string } | null;
  assigneeUser?: { id: string; name: string } | null;
  assigneeTech?: { id: string; fullName: string; techId: string } | null;
  createdByUser?: { id: string; name: string } | null;
  createdByTech?: { id: string; fullName: string; techId: string } | null;
}

export interface ILeadCampaign {
  id: string;
  slug: string;
  name: string;
  isActive: boolean;
  branchId: string | null;
  createdAt: Date;
  updatedAt: Date;
  branch?: { id: string; name: string; code: string } | null;
  _count?: { leads: number };
}

export interface PaginatedLeads {
  data: ILead[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}
