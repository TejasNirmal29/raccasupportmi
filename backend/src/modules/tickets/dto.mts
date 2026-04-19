// src/modules/ticket/dto.mts
import { z } from "zod";
import { $Enums } from "@prisma/client.ts";

const { TicketStatus, TicketPriority } = $Enums;
const cuidField = (label: string) => z.cuid(`Invalid ${label} format`);

// ─── Create ───────────────────────────────────────────────────────────────────
export const CreateTicketDto = z.object({
  customerId: cuidField("customerId"),

  // Optional override for secondary/on-site contact
  secondaryPhone: z
    .string()
    .regex(
      /^[6-9]\d{9}$/,
      "Secondary phone must be a valid 10-digit Indian mobile number",
    )
    .optional(),

  productCategoryId: cuidField("productCategoryId"),
  otherProduct: z
    .string()
    .min(2, "otherProduct must be at least 2 characters")
    .max(100, "otherProduct must not exceed 100 characters")
    .trim()
    .optional(),

  priority: z.enum(TicketPriority).default(TicketPriority.NORMAL),

  issueBrief: z
    .string({ error: "Issue brief is required" })
    .min(5, "Issue brief must be at least 5 characters")
    .max(100, "Issue brief must not exceed 100 characters")
    .trim(),

  description: z
    .string()
    .min(10, "Description must be at least 10 characters")
    .max(500, "Description must not exceed 500 characters")
    .trim()
    .optional(),

  serviceLocation: z.string().max(200).trim().optional(),

  // Technician assignment at creation time (optional)
  technicianId: cuidField("technicianId").optional(),
});

export type CreateTicketDtoType = z.infer<typeof CreateTicketDto>;

// ─── Update ticket fields (SUPER_ADMIN) ──────────────────────────────────────
export const UpdateTicketDto = z
  .object({
    priority: z.enum(TicketPriority).optional(),
    issueBrief: z.string().min(5).max(100).trim().optional(),
    description: z.string().min(10).max(500).trim().optional(),
    serviceLocation: z.string().max(200).trim().optional(),
    secondaryPhone: z
      .string()
      .regex(/^[6-9]\d{9}$/, "Must be a valid 10-digit Indian mobile number")
      .nullable()
      .optional(),
  })
  .superRefine((d, ctx) => {
    if (
      d.priority === undefined &&
      d.issueBrief === undefined &&
      d.description === undefined &&
      d.serviceLocation === undefined &&
      d.secondaryPhone === undefined
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "At least one field must be provided",
      });
    }
  });

export type UpdateTicketDtoType = z.infer<typeof UpdateTicketDto>;

// ─── Assign technician (SUPER_ADMIN) ─────────────────────────────────────────
export const AssignTechnicianDto = z.object({
  technicianId: cuidField("technicianId"),
});

export type AssignTechnicianDtoType = z.infer<typeof AssignTechnicianDto>;

// ─── Update status ────────────────────────────────────────────────────────────
// DONE is excluded — use the close endpoint (technician must supply outcome)

export const UpdateStatusDto = z.object({
  status: z.enum([TicketStatus.PENDING, TicketStatus.PARTIAL_DONE] as const, {
    error:
      "Status must be PENDING or PARTIAL_DONE. Use the close endpoint to mark DONE.",
  }),
  note: z.string().max(500).trim().optional(),
  // CHANGE THIS:
  proofPhotoUrls: z
    .array(z.string().min(1, "Proof photo path is required"))
    .optional(),
});

export type UpdateStatusDtoType = z.infer<typeof UpdateStatusDto>;

// ─── Close ticket (TECHNICIAN — assigned only; SUPER_ADMIN — any) ─────────────
// Technician must supply callOutcome + workNotes; proofPhotoUrls required for
// PARTIAL_DONE as well as DONE.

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
  proofPhotoUrls: z
    .array(z.string().min(1, "Proof photo path is required"))
    .default([]),
  note: z.string().max(500).trim().optional(),
});

export type CloseTicketDtoType = z.infer<typeof CloseTicketDto>;

// ─── List query ───────────────────────────────────────────────────────────────
export const TicketListQueryDto = z
  .object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(10),
    status: z.enum(TicketStatus).optional(),
    priority: z.enum(TicketPriority).optional(),
    search: z.string().trim().optional(),
    fromDate: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, "fromDate must be YYYY-MM-DD")
      .optional(),
    toDate: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, "toDate must be YYYY-MM-DD")
      .optional(),
  })
  .transform((raw) => ({
    ...raw,
    fromDate: raw.fromDate ? new Date(raw.fromDate) : undefined,
    toDate: raw.toDate
      ? new Date(new Date(raw.toDate).setHours(23, 59, 59, 999))
      : undefined,
  }));

export type TicketListQueryDtoType = z.infer<typeof TicketListQueryDto>;

// ─── Param ────────────────────────────────────────────────────────────────────
export const IdParamDto = z.object({ id: cuidField("id") });
export type IdParamDtoType = z.infer<typeof IdParamDto>;
