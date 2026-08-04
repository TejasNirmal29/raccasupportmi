// src/modules/inventory/dto.mts

import { z } from "zod";

const nullableDescription = z.string().trim().max(1000).optional().nullable();

// ─── Create / Update item ─────────────────────────────────────────────────────

export const CreateInventoryItemDto = z.object({
  sku: z.string().trim().min(1).max(80),
  name: z.string().trim().min(1).max(200),
  description: nullableDescription,
  unit: z.string().trim().max(40).optional().nullable(),
  unitPrice: z.coerce.number().min(0).optional().nullable(),
  reorderLevel: z.coerce.number().min(0).optional().nullable(),
  isActive: z.coerce.boolean().optional().default(true),
  productCategoryId: z
    .string()
    .cuid("Invalid category ID")
    .optional()
    .nullable(),
});
export type CreateInventoryItemDtoType = z.infer<typeof CreateInventoryItemDto>;

export const UpdateInventoryItemDto = CreateInventoryItemDto.partial().refine(
  (data) => Object.keys(data).length > 0,
  { message: "At least one field must be provided" },
);
export type UpdateInventoryItemDtoType = z.infer<typeof UpdateInventoryItemDto>;

// ─── List / get queries ───────────────────────────────────────────────────────

export const InventoryItemListQueryDto = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(25),
  search: z.string().trim().optional(),
  isActive: z.coerce.boolean().optional(),
  includeDeleted: z.coerce.boolean().optional(),
  productCategoryId: z.string().cuid("Invalid category ID").optional(),
  branchId: z.string().min(1).optional(),
});
export type InventoryItemListQueryDtoType = z.infer<
  typeof InventoryItemListQueryDto
>;

export const InventoryItemGetQueryDto = z.object({
  branchId: z.string().min(1).optional(),
});
export type InventoryItemGetQueryDtoType = z.infer<
  typeof InventoryItemGetQueryDto
>;

// ─── Stock adjustment ─────────────────────────────────────────────────────────

export const StockAdjustDto = z.object({
  branchId: z.string().min(1, "branchId is required"),
  quantity: z.coerce.number().positive("Quantity must be greater than 0"),
  reason: z.string().trim().max(500).optional().nullable(),
});
export type StockAdjustDtoType = z.infer<typeof StockAdjustDto>;

// ─── Serials ──────────────────────────────────────────────────────────────────

export const AddInventorySerialsDto = z.object({
  serialNumbers: z
    .array(z.string().trim().min(1).max(120))
    .min(1, "At least one serial number is required")
    .max(100, "Maximum 100 serial numbers per request"),
  branchId: z.string().min(1, "branchId is required"),
});
export type AddInventorySerialsDtoType = z.infer<typeof AddInventorySerialsDto>;

export const InventorySerialListQueryDto = z.object({
  branchId: z.string().min(1).optional(),
});
export type InventorySerialListQueryDtoType = z.infer<
  typeof InventorySerialListQueryDto
>;

export const InventorySerialSearchQueryDto = z.object({
  search: z.string().trim().optional(),
  customerId: z.string().cuid("Invalid customerId").optional(),
  status: z.enum(["IN_STOCK", "SOLD", "RETIRED"]).optional(),
  limit: z.coerce.number().int().min(1).max(50).default(25),
  branchId: z.string().min(1).optional(),
});
export type InventorySerialSearchQueryDtoType = z.infer<
  typeof InventorySerialSearchQueryDto
>;

export const InventorySerialLookupQueryDto = z.object({
  serial: z.string().trim().min(1).max(120),
  branchId: z.string().min(1).optional(),
});
export type InventorySerialLookupQueryDtoType = z.infer<
  typeof InventorySerialLookupQueryDto
>;

// ─── Register sale (starts warranty) ──────────────────────────────────────────

export const RegisterSerialSaleDto = z.object({
  serialIds: z.array(z.string().cuid("Invalid serial ID")).min(1).max(50),
  customerId: z.string().cuid("Invalid customerId"),
  branchId: z.string().min(1, "branchId is required"),
  soldAt: z.coerce.date(),
  warrantyMonths: z.coerce.number().int().min(1).max(120),
  warrantyStart: z.coerce.date().optional(),
  warrantyNotes: z.string().trim().max(500).optional().nullable(),
});
export type RegisterSerialSaleDtoType = z.infer<typeof RegisterSerialSaleDto>;

// ─── Params ───────────────────────────────────────────────────────────────────

export const IdParamDto = z.object({ id: z.string().cuid("Invalid ID") });
export type IdParamDtoType = z.infer<typeof IdParamDto>;

export const SerialIdParamDto = z.object({
  id: z.string().cuid("Invalid ID"),
  serialId: z.string().cuid("Invalid serial ID"),
});
export type SerialIdParamDtoType = z.infer<typeof SerialIdParamDto>;
