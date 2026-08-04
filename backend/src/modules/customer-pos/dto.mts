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
  filePath: optionalText(500),
  fileName: optionalText(255),
  notes: optionalText(2000),
});
export type CreateCustomerPoDtoType = z.infer<typeof CreateCustomerPoDto>;

export const UpdateCustomerPoDto = z
  .object({
    poNumber: z.string().trim().min(1).max(100).optional(),
    customerId: z.string().cuid("Invalid customer ID").optional(),
    branchId: z.string().min(1).optional(),
    quotationId: z.string().cuid("Invalid quotation ID").optional().nullable(),
    receivedDate: z.coerce.date().optional(),
    status: z.nativeEnum(CustomerPoStatus).optional(),
    filePath: optionalText(500),
    fileName: optionalText(255),
    notes: optionalText(2000),
  })
  .refine((d) => Object.keys(d).length > 0, {
    message: "At least one field must be provided",
  });
export type UpdateCustomerPoDtoType = z.infer<typeof UpdateCustomerPoDto>;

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
