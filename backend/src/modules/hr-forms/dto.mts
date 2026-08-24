import { z } from "zod";
import { HrFormKind, HrFormSubmissionStatus } from "@prisma/client.ts";
import { HR_RETURN_DOC_TYPES } from "./constants.mts";

const nameField = z.string().trim().min(2).max(100);

const phoneField = z
  .string()
  .trim()
  .regex(/^[6-9]\d{9}$/, "Invalid Indian mobile number");

const emailField = z.string().trim().toLowerCase().email("Invalid email");

const panField = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z]{5}[0-9]{4}[A-Z]{1}$/, "Invalid PAN number");

const optionalString = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .nullable()
    .transform((v) => (v ? v : undefined));

export const HrFormKindSlugDto = z.object({
  kind: z.enum(["onboarding", "retirement"]),
});
export type HrFormKindSlugDtoType = z.infer<typeof HrFormKindSlugDto>;

export const PublicHrFormQueryDto = z.object({
  token: z.string().trim().min(16).max(128),
});
export type PublicHrFormQueryDtoType = z.infer<typeof PublicHrFormQueryDto>;

export const SubmitOnboardingDto = z.object({
  token: z.string().trim().min(16).max(128),
  fullName: nameField,
  phone: phoneField,
  email: emailField,
  city: nameField,
  panNumber: panField.optional().nullable().transform((v) => v ?? undefined),
  address: optionalString(500),
  joinDate: z.coerce.date().optional(),
  dob: z.coerce.date().optional().nullable().transform((v) => v ?? undefined),
});
export type SubmitOnboardingDtoType = z.infer<typeof SubmitOnboardingDto>;

export const SubmitRetirementDto = z.object({
  token: z.string().trim().min(16).max(128),
  techId: z.string().trim().min(3).max(32),
  phone: phoneField,
  lastWorkingDate: z.coerce.date(),
  reason: z.enum(["RETIREMENT", "RESIGNATION", "CONTRACT_END", "OTHER"]),
  remarks: optionalString(2000),
  requestedReturnDocs: z
    .array(z.enum(HR_RETURN_DOC_TYPES))
    .min(1, "Select at least one document you need from HR"),
  returnDocsNote: optionalString(2000),
});
export type SubmitRetirementDtoType = z.infer<typeof SubmitRetirementDto>;

export const RetirementStatusQueryDto = z.object({
  token: z.string().trim().min(16).max(128),
  accessToken: z.string().trim().min(16).max(128),
});
export type RetirementStatusQueryDtoType = z.infer<
  typeof RetirementStatusQueryDto
>;

export const RetirementDownloadQueryDto = RetirementStatusQueryDto.extend({
  attachmentId: z.string().cuid("Invalid attachment"),
});
export type RetirementDownloadQueryDtoType = z.infer<
  typeof RetirementDownloadQueryDto
>;

export const UploadReturnDocsDto = z.preprocess(
  (raw) => {
    if (!raw || typeof raw !== "object") return raw;
    const o = raw as Record<string, unknown>;
    let docTypes = o.docTypes ?? o.docType;
    if (typeof docTypes === "string") {
      const trimmed = docTypes.trim();
      if (trimmed.startsWith("[")) {
        try {
          docTypes = JSON.parse(trimmed);
        } catch {
          docTypes = [trimmed];
        }
      } else {
        docTypes = [trimmed];
      }
    }
    if (!Array.isArray(docTypes)) {
      docTypes = docTypes != null ? [docTypes] : [];
    }
    return { docTypes };
  },
  z.object({
    docTypes: z
      .array(z.enum(HR_RETURN_DOC_TYPES))
      .min(1, "Select at least one document type"),
  }),
);
export type UploadReturnDocsDtoType = z.infer<typeof UploadReturnDocsDto>;

export const HrFormSubmissionListQueryDto = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(10),
  kind: z.nativeEnum(HrFormKind).optional(),
  status: z.nativeEnum(HrFormSubmissionStatus).optional(),
  search: z.string().trim().optional(),
});
export type HrFormSubmissionListQueryDtoType = z.infer<
  typeof HrFormSubmissionListQueryDto
>;

export const IdParamDto = z.object({ id: z.string().cuid("Invalid ID") });
export type IdParamDtoType = z.infer<typeof IdParamDto>;

export const AttachmentParamDto = z.object({
  id: z.string().cuid("Invalid ID"),
  attachmentId: z.string().cuid("Invalid attachment"),
});
export type AttachmentParamDtoType = z.infer<typeof AttachmentParamDto>;

export const UpdateHrFormLinkDto = z.object({
  isActive: z.boolean(),
});
export type UpdateHrFormLinkDtoType = z.infer<typeof UpdateHrFormLinkDto>;

export const ApproveOnboardingDto = z.object({
  orgRoleId: z.string().cuid("Invalid org role ID"),
  branchIds: z.array(z.string().min(1)).min(1).optional(),
  primaryBranchId: z.string().min(1).optional(),
  canViewAllBranches: z.boolean().optional().default(false),
  reviewNote: optionalString(2000),
});
export type ApproveOnboardingDtoType = z.infer<typeof ApproveOnboardingDto>;

export const ReviewHrFormDto = z.object({
  reviewNote: optionalString(2000),
});
export type ReviewHrFormDtoType = z.infer<typeof ReviewHrFormDto>;

export function slugToKind(slug: "onboarding" | "retirement"): HrFormKind {
  return slug === "onboarding" ? HrFormKind.ONBOARDING : HrFormKind.RETIREMENT;
}
