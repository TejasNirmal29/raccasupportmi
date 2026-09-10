// src/modules/leads/dto.mts

import { z } from "zod";
import { LeadPlatform, LeadStatus } from "@prisma/client.ts";
import {
  isValidContactPhone,
  normalizeContactPhone,
} from "@/lib/phone.mts";
import { PUBLIC_PLATFORM_SLUGS } from "./platform.mts";

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .nullable()
    .transform((v) => (v === "" || v == null ? null : v));

const requiredText = (max: number) => z.string().trim().min(1).max(max);

/** International contact phone (E.164 digit length); not India-only. */
const contactPhone = z
  .string()
  .trim()
  .min(1, "Phone is required")
  .max(32)
  .transform((v) => normalizeContactPhone(v))
  .refine(isValidContactPhone, {
    message: "Enter a valid phone number (7–15 digits, any country)",
  });

const email = z.string().trim().email().max(120);

/** Campaign / lead ids may be cuid or seeded custom ids. */
const entityId = z.string().trim().min(1).max(64);

const campaignSlug = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Slug must be lowercase letters, numbers, hyphens")
  .min(2)
  .max(60);

export const PublicLeadParamsDto = z.object({
  campaign: campaignSlug,
  platform: z
    .string()
    .trim()
    .toLowerCase()
    .refine((v) => PUBLIC_PLATFORM_SLUGS.includes(v), {
      message: "Unknown platform",
    }),
});
export type PublicLeadParamsDtoType = z.infer<typeof PublicLeadParamsDto>;

export const PublicSubmitLeadDto = z.object({
  companyName: requiredText(200),
  contactName: requiredText(120),
  email,
  phone: contactPhone,
  city: requiredText(100),
  address: optionalText(500),
  notes: optionalText(2000),
  /** Honeypot — bots fill this; humans leave it empty. */
  website: z.string().max(200).optional(),
  utmSource: optionalText(120),
  utmMedium: optionalText(120),
  utmCampaign: optionalText(120),
  utmContent: optionalText(120),
  utmTerm: optionalText(120),
});
export type PublicSubmitLeadDtoType = z.infer<typeof PublicSubmitLeadDto>;

export const LeadListQueryDto = z.object({
  page: z.coerce.number().int().min(1).default(1).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(25).optional(),
  search: z.string().trim().max(120).optional(),
  status: z.nativeEnum(LeadStatus).optional(),
  platform: z.nativeEnum(LeadPlatform).optional(),
  campaignId: entityId.optional(),
  branchId: entityId.optional(),
  assigneeType: z.enum(["USER", "TECHNICIAN"]).optional(),
  assigneeId: entityId.optional(),
});
export type LeadListQueryDtoType = z.infer<typeof LeadListQueryDto>;

export const IdParamDto = z.object({ id: entityId });
export type IdParamDtoType = z.infer<typeof IdParamDto>;

export const CreateLeadDto = z
  .object({
    companyName: requiredText(200),
    contactName: requiredText(120),
    email,
    phone: contactPhone,
    city: requiredText(100),
    address: optionalText(500),
    notes: optionalText(2000),
    campaignId: entityId.optional().nullable(),
    branchId: entityId.optional().nullable(),
    status: z.nativeEnum(LeadStatus).optional(),
    assigneeType: z.enum(["USER", "TECHNICIAN"]).optional(),
    assigneeId: entityId.optional(),
  })
  .superRefine((data, ctx) => {
    if (Boolean(data.assigneeType) !== Boolean(data.assigneeId)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "assigneeType and assigneeId must be provided together",
        path: ["assigneeId"],
      });
    }
  });
export type CreateLeadDtoType = z.infer<typeof CreateLeadDto>;

export const UpdateLeadDto = z
  .object({
    companyName: requiredText(200).optional(),
    contactName: requiredText(120).optional(),
    email: email.optional(),
    phone: contactPhone.optional(),
    city: requiredText(100).optional(),
    address: optionalText(500),
    notes: optionalText(2000),
    campaignId: entityId.optional().nullable(),
    branchId: entityId.optional().nullable(),
    status: z.nativeEnum(LeadStatus).optional(),
  })
  .refine((d) => Object.keys(d).length > 0, { message: "No fields to update" });
export type UpdateLeadDtoType = z.infer<typeof UpdateLeadDto>;

export const AssignLeadDto = z
  .object({
    assigneeType: z.enum(["USER", "TECHNICIAN"]).optional(),
    assigneeId: entityId.optional(),
  })
  .superRefine((data, ctx) => {
    if (Boolean(data.assigneeType) !== Boolean(data.assigneeId)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "assigneeType and assigneeId must be provided together",
        path: ["assigneeId"],
      });
    }
  });
export type AssignLeadDtoType = z.infer<typeof AssignLeadDto>;

export const CreateCampaignDto = z.object({
  name: requiredText(120),
  slug: campaignSlug,
  branchId: entityId.optional().nullable(),
  isActive: z.boolean().optional(),
});
export type CreateCampaignDtoType = z.infer<typeof CreateCampaignDto>;

export const UpdateCampaignDto = z
  .object({
    name: requiredText(120).optional(),
    slug: campaignSlug.optional(),
    branchId: entityId.optional().nullable(),
    isActive: z.boolean().optional(),
  })
  .refine((d) => Object.keys(d).length > 0, { message: "No fields to update" });
export type UpdateCampaignDtoType = z.infer<typeof UpdateCampaignDto>;

export const CampaignListQueryDto = z.object({
  search: z.string().trim().max(120).optional(),
  isActive: z
    .enum(["true", "false"])
    .optional()
    .transform((v) => (v === undefined ? undefined : v === "true")),
});
export type CampaignListQueryDtoType = z.infer<typeof CampaignListQueryDto>;
