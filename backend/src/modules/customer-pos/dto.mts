// src/modules/customer-pos/dto.mts

import { z } from "zod";
import { CustomerPoStatus } from "@prisma/client.ts";

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .nullable()
    .transform((v) => (v === "" ? null : v));

const customerPoLineIdSchema = z
  .string()
  .trim()
  .min(1, "Invalid PO line ID")
  .max(64, "Invalid PO line ID")
  .refine(
    (val) =>
      /^cpol_[0-9a-f]{32}$/.test(val) ||
      z.string().cuid().safeParse(val).success,
    "Invalid PO line ID",
  );

export const CustomerPoLineInputSchema = z
  .object({
    id: customerPoLineIdSchema.optional(),
    productId: z.string().cuid("Invalid product ID").optional(),
    description: z.string().trim().min(1).max(10000).optional(),
    sku: optionalText(100),
    uom: optionalText(50),
    hsnSac: optionalText(50),
    orderedQty: z.coerce.number().positive("Ordered quantity must be greater than 0"),
  })
  .superRefine((val, ctx) => {
    if (!val.productId && !val.description?.trim()) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["productId"],
        message: "Select a catalog product or enter a description",
      });
    }
  });
export type CustomerPoLineInputType = z.infer<typeof CustomerPoLineInputSchema>;

const parseLinesPreprocess = (v: unknown) => {
  if (typeof v === "string") {
    const trimmed = v.trim();
    if (!trimmed) return undefined;
    try {
      return JSON.parse(trimmed);
    } catch {
      return v;
    }
  }
  return v;
};

export const CreateCustomerPoDto = z.object({
  poNumber: z.string().trim().min(1).max(100),
  customerId: z.string().cuid("Invalid customer ID"),
  branchId: z
    .string()
    .min(1)
    .optional()
    .nullable()
    .transform((v) => (v === "" || v == null ? undefined : v)),
  quotationId: z.preprocess(
    (v) => (v === "" || v === undefined ? null : v),
    z.string().cuid("Invalid quotation ID").nullable().optional(),
  ),
  receivedDate: z.coerce.date(),
  notes: optionalText(2000),
  lines: z.preprocess(parseLinesPreprocess, z.array(CustomerPoLineInputSchema).optional()),
});
export type CreateCustomerPoDtoType = z.infer<typeof CreateCustomerPoDto>;

export const UpdateCustomerPoDto = z.object({
  poNumber: z.string().trim().min(1).max(100).optional(),
  customerId: z.string().cuid("Invalid customer ID").optional(),
  branchId: z.string().min(1).optional(),
  quotationId: z.preprocess(
    (v) => (v === "" ? null : v),
    z.string().cuid("Invalid quotation ID").optional().nullable(),
  ),
  receivedDate: z.coerce.date().optional(),
  status: z.nativeEnum(CustomerPoStatus).optional(),
  removeFile: z
    .preprocess((v) => {
      if (v === "true") return true;
      if (v === "false") return false;
      return v;
    }, z.boolean().optional()),
  notes: optionalText(2000),
  lines: z.preprocess(
    parseLinesPreprocess,
    z.array(CustomerPoLineInputSchema).optional(),
  ),
});
export type UpdateCustomerPoDtoType = z.infer<typeof UpdateCustomerPoDto>;

export const ReviseCustomerPoDto = z.object({
  poNumber: z.string().trim().min(1).max(100).optional(),
  quotationId: z.preprocess(
    (v) => (v === "" ? null : v),
    z.string().cuid("Invalid quotation ID").optional().nullable(),
  ),
  notes: optionalText(2000),
});
export type ReviseCustomerPoDtoType = z.infer<typeof ReviseCustomerPoDto>;

export const CustomerPoListQueryDto = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(25),
  search: z.string().trim().optional(),
  status: z.nativeEnum(CustomerPoStatus).optional(),
  customerId: z.string().cuid("Invalid customer ID").optional(),
  branchId: z.string().min(1).optional(),
});
export type CustomerPoListQueryDtoType = z.infer<typeof CustomerPoListQueryDto>;

export const IdParamDto = z.object({ id: z.string().cuid("Invalid ID") });
export type IdParamDtoType = z.infer<typeof IdParamDto>;

export const DcPrefillQueryDto = z.object({
  excludeDcId: z.string().cuid("Invalid excludeDcId").optional(),
});
export type DcPrefillQueryDtoType = z.infer<typeof DcPrefillQueryDto>;

export const DcSelectableQueryDto = z.object({
  branchId: z.string().min(1).optional(),
  includePoId: z.string().cuid("Invalid includePoId").optional(),
  excludeDcId: z.string().cuid("Invalid excludeDcId").optional(),
  search: z.string().trim().optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
});
export type DcSelectableQueryDtoType = z.infer<typeof DcSelectableQueryDto>;
