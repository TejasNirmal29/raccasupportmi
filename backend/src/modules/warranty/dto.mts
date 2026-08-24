import { z } from "zod";

export const CreateWarrantyDto = z
  .object({
    customerId: z.string().cuid("Invalid customer ID"),
    productCategoryId: z.string().cuid("Invalid category ID"),
    productId: z.string().cuid("Invalid product ID").optional().nullable(),
    serialNumber: z.string().min(1).max(100).trim(),
    description: z.string().max(500).trim().optional(),
    startDate: z.coerce.date(),
    periodYears: z.coerce.number().int().min(0).max(20).default(0),
    periodMonths: z.coerce.number().int().min(0).max(11).default(0),
    invoiceUrl: z.string().optional(),
  })
  .refine((d) => d.periodYears > 0 || d.periodMonths > 0, {
    message: "Warranty period must be at least 1 month",
    path: ["periodMonths"],
  });
export type CreateWarrantyDtoType = z.infer<typeof CreateWarrantyDto>;

export const UpdateWarrantyDto = z
  .object({
    description: z.string().max(500).trim().optional(),
    startDate: z.coerce.date().optional(),
    periodYears: z.coerce.number().int().min(0).max(20).optional(),
    periodMonths: z.coerce.number().int().min(0).max(11).optional(),
    status: z.enum(["ACTIVE", "EXPIRED", "VOID"]).optional(),
    invoiceUrl: z.string().optional(),
    productId: z
      .union([z.string().cuid("Invalid product ID"), z.literal("")])
      .optional()
      .nullable()
      .transform((v) => (v === "" ? null : v)),
    productCategoryId: z.string().cuid("Invalid category ID").optional(),
  })
  .refine(
    (d) =>
      d.description !== undefined ||
      d.startDate !== undefined ||
      d.periodYears !== undefined ||
      d.periodMonths !== undefined ||
      d.status !== undefined ||
      d.invoiceUrl !== undefined ||
      d.productId !== undefined ||
      d.productCategoryId !== undefined,
    { message: "At least one field required" },
  );
export type UpdateWarrantyDtoType = z.infer<typeof UpdateWarrantyDto>;

export const WarrantyListQueryDto = z
  .object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(10),
    search: z.string().trim().optional(),
    customerId: z.string().cuid().optional(),
    productCategoryId: z.string().cuid().optional(),
    status: z.enum(["ACTIVE", "EXPIRED", "VOID"]).optional(),
    fromDate: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/)
      .optional(),
    toDate: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/)
      .optional(),
    branchId: z.string().trim().optional(),
    // passthrough export-only params
    preset: z.string().optional(),
    _t: z.coerce.number().optional(),
  })
  .transform((raw) => ({
    ...raw,
    fromDate: raw.fromDate ? new Date(raw.fromDate) : undefined,
    toDate: raw.toDate
      ? new Date(new Date(raw.toDate).setHours(23, 59, 59, 999))
      : undefined,
  }));

export type WarrantyListQueryDtoType = z.infer<typeof WarrantyListQueryDto>;

export const WarrantyLookupQueryDto = z.object({
  serialNumber: z.string().min(1).max(100).trim(),
  customerId: z.cuid("Invalid customer ID"),
});
export type WarrantyLookupQueryDtoType = z.infer<typeof WarrantyLookupQueryDto>;

export const IdParamDto = z.object({ id: z.string().cuid("Invalid ID") });
export type IdParamDtoType = z.infer<typeof IdParamDto>;
