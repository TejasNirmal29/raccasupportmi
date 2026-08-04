// src/modules/ticket/dto.mts
import { z } from "zod";
import { $Enums } from "@prisma/client.ts";

const { TicketStatus, TicketPriority } = $Enums;
const cuidField = (label: string) => z.string().cuid(`Invalid ${label} format`);

// ─── Create ───────────────────────────────────────────────────────────────────
export const CreateTicketDto = z.object({
  customerId: cuidField("customerId"),
  productCategoryId: cuidField("productCategoryId"),
  jobTypeId: cuidField("jobTypeId"),

  issueTypeId: cuidField("issueTypeId").optional(),
  otherProduct: z.string().min(2).max(100).trim().optional(),

  serialNumber: z.string().min(1).max(100).trim().optional(),
  secondaryPhone: z
    .string()
    .regex(/^[6-9]\d{9}$/, "Must be a valid 10-digit Indian mobile number")
    .optional(),
  otherJobType: z.string().min(2).max(200).trim().optional(),
  priority: z.enum(TicketPriority).default(TicketPriority.NORMAL),
  issueBrief: z
    .string({ error: "Issue brief is required" })
    .min(5)
    .max(100)
    .trim(),
  description: z.string().min(10).max(500).trim().optional(),
  serviceLocation: z.string().max(200).trim().optional(),

  technicianId: cuidField("technicianId").optional(),
  // Multiple technicians assignment on creation
  technicianIds: z.array(cuidField("technicianId")).optional(),
  branchId: z.string().min(1, "Invalid branchId").optional(),
});

export type CreateTicketDtoType = z.infer<typeof CreateTicketDto>;

// ─── Update (SUPER_ADMIN) ─────────────────────────────────────────────────────
export const UpdateTicketDto = z
  .object({
    priority: z.enum(TicketPriority).optional(),
    issueBrief: z.string().min(5).max(100).trim().optional(),
    description: z.string().min(10).max(500).trim().optional(),
    serviceLocation: z.string().max(200).trim().optional(),
    serialNumber: z.string().min(1).max(100).trim().nullable().optional(),
    secondaryPhone: z
      .string()
      .regex(/^[6-9]\d{9}$/, "Must be a valid 10-digit Indian mobile number")
      .nullable()
      .optional(),
    issueTypeId: cuidField("issueTypeId").nullable().optional(),
    jobTypeId: cuidField("jobTypeId").optional(),
    otherProduct: z.string().min(2).max(100).trim().nullable().optional(),
    otherJobType: z.string().min(2).max(200).trim().nullable().optional(),
  })
  .superRefine((d, ctx) => {
    const hasField = Object.values(d).some((v) => v !== undefined);
    if (!hasField) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "At least one field must be provided",
      });
    }
  });

export type UpdateTicketDtoType = z.infer<typeof UpdateTicketDto>;

// ─── Assign technician (SUPER_ADMIN) ─────────────────────────────────────────
// Accepts either single technicianId (backwards compat) or array technicianIds
export const AssignTechnicianDto = z
  .object({
    technicianId: cuidField("technicianId").optional(),
    technicianIds: z.array(cuidField("technicianId")).optional(),
  })
  .refine(
    (data) =>
      data.technicianId ||
      (data.technicianIds && data.technicianIds.length > 0),
    {
      message:
        "Must provide either technicianId or non-empty technicianIds array",
    },
  );
export type AssignTechnicianDtoType = z.infer<typeof AssignTechnicianDto>;

// ─── Update status (PENDING / PARTIAL_DONE only — DONE via close endpoint) ───
export const UpdateStatusDto = z.object({
  status: z.enum([TicketStatus.PENDING, TicketStatus.PARTIAL_DONE] as const, {
    error:
      "Status must be PENDING or PARTIAL_DONE. Use the close endpoint for DONE.",
  }),
  note: z.string().max(500).trim().optional(),
  proofPhotoUrls: z.array(z.string().min(1)).optional(),
});
export type UpdateStatusDtoType = z.infer<typeof UpdateStatusDto>;

// ─── Close ticket ─────────────────────────────────────────────────────────────
export const CloseTicketDto = z.object({
  callOutcome: z
    .string({ error: "Call outcome is required" })
    .min(5)
    .max(100)
    .trim(),
  workNotes: z
    .string({ error: "Work notes are required" })
    .min(5)
    .max(500)
    .trim(),
  proofPhotoUrls: z.array(z.string().min(1)).default([]),
  note: z.string().max(500).trim().optional(),
});
export type CloseTicketDtoType = z.infer<typeof CloseTicketDto>;

// ─── List query ───────────────────────────────────────────────────────────────
// In dto.mts — replace TicketListQueryDto
export const TicketListQueryDto = z
  .object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(10),
    status: z.enum(TicketStatus).optional(),
    priority: z.enum(TicketPriority).optional(),
    search: z.string().trim().optional(),
    productCategoryId: z.string().optional(),
    jobTypeId: z.string().optional(),
    technicianId: z.string().optional(),
    fromDate: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/)
      .optional(),
    toDate: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/)
      .optional(),
    // ↓ export-only params — pass through without validation
    from: z.string().optional(),
    to: z.string().optional(),
    preset: z.string().optional(),
    _t: z.coerce.number().optional(),
    branchId: z.string().trim().optional(),
  })
  .transform((raw) => ({
    ...raw,
    fromDate: raw.fromDate ? new Date(raw.fromDate) : undefined,
    toDate: raw.toDate
      ? new Date(new Date(raw.toDate).setHours(23, 59, 59, 999))
      : undefined,
  }));
export type TicketListQueryDtoType = z.infer<typeof TicketListQueryDto>;

// ─── Remove technician (SUPER_ADMIN) ────────────────────────────────────────
// Remove one or more technicians from ticket
export const RemoveTechnicianDto = z
  .object({
    technicianId: cuidField("technicianId").optional(),
    technicianIds: z.array(cuidField("technicianId")).optional(),
  })
  .refine(
    (data) =>
      data.technicianId ||
      (data.technicianIds && data.technicianIds.length > 0),
    {
      message:
        "Must provide either technicianId or non-empty technicianIds array to remove",
    },
  );
export type RemoveTechnicianDtoType = z.infer<typeof RemoveTechnicianDto>;

// ─── Param ────────────────────────────────────────────────────────────────────
export const IdParamDto = z.object({ id: cuidField("id") });
export type IdParamDtoType = z.infer<typeof IdParamDto>;
