import { z } from "zod";

export const CreateWarrantyDto = z
  .object({
    customerId: z.string().cuid("Invalid customer ID"),
    productCategoryId: z.string().cuid("Invalid category ID"),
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
  })
  .refine(
    (d) =>
      d.description !== undefined ||
      d.startDate !== undefined ||
      d.periodYears !== undefined ||
      d.periodMonths !== undefined ||
      d.status !== undefined ||
      d.invoiceUrl !== undefined,
    { message: "At least one field required" },
  );
export type UpdateWarrantyDtoType = z.infer<typeof UpdateWarrantyDto>;

export const WarrantyListQueryDto = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(10),
  search: z.string().trim().optional(),
  customerId: z.string().cuid().optional(),
  productCategoryId: z.string().cuid().optional(),
  status: z.enum(["ACTIVE", "EXPIRED", "VOID"]).optional(),
});
export type WarrantyListQueryDtoType = z.infer<typeof WarrantyListQueryDto>;

export const WarrantyLookupQueryDto = z.object({
  serialNumber: z.string().min(1).max(100).trim(),
  customerId: z.cuid("Invalid customer ID"),
});
export type WarrantyLookupQueryDtoType = z.infer<typeof WarrantyLookupQueryDto>;

export const IdParamDto = z.object({ id: z.string().cuid("Invalid ID") });
export type IdParamDtoType = z.infer<typeof IdParamDto>;
