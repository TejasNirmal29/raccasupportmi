// src/modules/purchase-enquiries/dto.mts

import { z } from "zod";
import { PurchaseEnquiryStatus } from "@prisma/client.ts";

const decimalField = (label: string, min = 0) =>
  z.coerce.number({ error: `${label} is required` }).min(min);

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .nullable()
    .transform((v) => (v === "" ? null : v));

const lineItemSchema = z.object({
  sortOrder: z.coerce.number().int().min(0).optional(),
  description: z.string().trim().min(1).max(10000),
  sku: optionalText(50),
  hsnSac: optionalText(50),
  uom: optionalText(20),
  quantity: decimalField("Quantity", 0.01),
  notes: optionalText(2000),
  productId: z.string().cuid("Invalid product ID").optional().nullable(),
});

function validUntilAfterIssueDate(data: {
  issueDate?: Date | null;
  validUntil?: Date | null;
}) {
  if (!data.issueDate || !data.validUntil) return true;
  const issue = new Date(data.issueDate);
  const until = new Date(data.validUntil);
  issue.setHours(0, 0, 0, 0);
  until.setHours(0, 0, 0, 0);
  return until >= issue;
}

export const CreatePurchaseEnquiryDto = z
  .object({
    branchId: z.string().min(1).optional(),
    vendorId: z.string().cuid("Invalid vendor ID").optional().nullable(),
    subject: optionalText(300),
    notes: optionalText(2000),
    issueDate: z.coerce.date(),
    validUntil: z.coerce.date().optional().nullable(),
    lineItems: z.array(lineItemSchema).min(1),
  })
  .refine(validUntilAfterIssueDate, {
    message: "Valid until must be on or after issue date",
    path: ["validUntil"],
  });
export type CreatePurchaseEnquiryDtoType = z.infer<
  typeof CreatePurchaseEnquiryDto
>;

export const UpdatePurchaseEnquiryDto = z
  .object({
    branchId: z.string().min(1).optional(),
    vendorId: z.string().cuid("Invalid vendor ID").optional().nullable(),
    subject: optionalText(300),
    notes: optionalText(2000),
    issueDate: z.coerce.date().optional(),
    validUntil: z.coerce.date().optional().nullable(),
    lineItems: z.array(lineItemSchema).min(1).optional(),
  })
  .refine((d) => Object.keys(d).length > 0, {
    message: "At least one field must be provided",
  })
  .refine(validUntilAfterIssueDate, {
    message: "Valid until must be on or after issue date",
    path: ["validUntil"],
  });
export type UpdatePurchaseEnquiryDtoType = z.infer<
  typeof UpdatePurchaseEnquiryDto
>;

export const PurchaseEnquiryListQueryDto = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(25),
  search: z.string().trim().optional(),
  status: z.nativeEnum(PurchaseEnquiryStatus).optional(),
  vendorId: z.string().cuid("Invalid vendor ID").optional(),
  branchId: z.string().min(1).optional(),
});
export type PurchaseEnquiryListQueryDtoType = z.infer<
  typeof PurchaseEnquiryListQueryDto
>;

export const IdParamDto = z.object({ id: z.string().cuid("Invalid ID") });
export type IdParamDtoType = z.infer<typeof IdParamDto>;

export const ConvertEnquiryDto = z.object({
  vendorId: z.string().cuid("Invalid vendor ID").optional(),
  notes: optionalText(2000),
});
export type ConvertEnquiryDtoType = z.infer<typeof ConvertEnquiryDto>;

export const CreateFromQuotationDto = z.object({
  quotationId: z.string().cuid("Invalid quotation ID"),
});
export type CreateFromQuotationDtoType = z.infer<typeof CreateFromQuotationDto>;
