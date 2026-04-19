// src/modules/product-category/dto.mts
import { z } from "zod";

const cuidField = (label: string) => z.cuid(`Invalid ${label} format`);

// ─── Create ───────────────────────────────────────────────────────────────────
export const CreateProductCategoryDto = z.object({
  name: z
    .string({ error: "Name is required" })
    .min(2,   "Name must be at least 2 characters")
    .max(100, "Name must not exceed 100 characters")
    .trim(),
  sortOrder: z
    .number({ error: "sortOrder must be a number" })
    .int()
    .min(0)
    .default(0)
    .optional(),
});

export type CreateProductCategoryDtoType = z.infer<typeof CreateProductCategoryDto>;

// ─── Update ───────────────────────────────────────────────────────────────────
export const UpdateProductCategoryDto = z
  .object({
    name:      z.string().min(2).max(100).trim().optional(),
    isActive:  z.boolean().optional(),
    sortOrder: z.number().int().min(0).optional(),
  })
  .superRefine((d, ctx) => {
    if (d.name === undefined && d.isActive === undefined && d.sortOrder === undefined) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: "At least one field must be provided" });
    }
  });

export type UpdateProductCategoryDtoType = z.infer<typeof UpdateProductCategoryDto>;

// ─── List query ───────────────────────────────────────────────────────────────
export const ProductCategoryListQueryDto = z
  .object({
    page:     z.string().optional(),
    limit:    z.string().optional(),
    isActive: z.string().optional(),
    search:   z.string().trim().optional(),
  })
  .transform((raw) => ({
    page:  raw.page  ? Math.max(1,   parseInt(raw.page,  10)) : 1,
    limit: raw.limit ? Math.min(100, Math.max(1, parseInt(raw.limit, 10))) : 10,
    isActive:
      raw.isActive === "true"  ? true  :
      raw.isActive === "false" ? false :
      undefined,
    search: raw.search,
  }));

export type ProductCategoryListQueryDtoType = z.infer<typeof ProductCategoryListQueryDto>;

// ─── Param ────────────────────────────────────────────────────────────────────
export const IdParamDto = z.object({ id: cuidField("id") });
export type IdParamDtoType = z.infer<typeof IdParamDto>;
