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

// ─── Stock add (serial-driven) ────────────────────────────────────────────────

const serialNumbersField = z
  .array(z.string().trim().min(1).max(120))
  .min(1, "At least one serial number is required")
  .max(100, "Maximum 100 serial numbers per request")
  .superRefine((arr, ctx) => {
    const seen = new Set<string>();
    for (const serial of arr) {
      const key = serial.toLowerCase();
      if (seen.has(key)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `Duplicate serial number: ${serial}`,
        });
        return;
      }
      seen.add(key);
    }
  });

/** @deprecated Prefer StockAddDto — kept for older clients that only send qty. */
export const StockAdjustDto = z.object({
  branchId: z.string().min(1, "branchId is required"),
  quantity: z.coerce.number().positive("Quantity must be greater than 0"),
  reason: z.string().trim().max(500).optional().nullable(),
});
export type StockAdjustDtoType = z.infer<typeof StockAdjustDto>;

export const StockAddDto = z
  .object({
    branchId: z.string().min(1, "branchId is required"),
    quantity: z.coerce
      .number()
      .int("Quantity must be a whole number")
      .positive("Quantity must be greater than 0"),
    // When omitted, we allow quantity-only stock add (no serial rows created).
    // When present, quantity must match serial count.
    serialNumbers: serialNumbersField.optional(),
    reason: z.string().trim().max(500).optional().nullable(),
  })
  .refine(
    (data) =>
      data.serialNumbers === undefined ||
      data.quantity === data.serialNumbers.length,
    {
      message: "Quantity must match the number of serial numbers",
      path: ["quantity"],
    },
  );
export type StockAddDtoType = z.infer<typeof StockAddDto>;

function normalizeStockOutPayload(raw: unknown) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return raw;
  const data = { ...(raw as Record<string, unknown>) };
  const serials = Array.isArray(data.serialIds)
    ? data.serialIds.filter(
        (id): id is string => typeof id === "string" && id.trim().length > 0,
      )
    : [];
  const qty =
    data.quantity == null || data.quantity === ""
      ? null
      : Number(data.quantity);
  const hasQty = qty != null && Number.isFinite(qty) && qty > 0;
  const quantityMode =
    data.mode === "QUANTITY" || (hasQty && serials.length === 0);

  if (quantityMode) {
    delete data.serialIds;
    delete data.mode;
    if (hasQty) data.quantity = qty;
    return data;
  }

  delete data.quantity;
  delete data.mode;
  data.serialIds = serials;
  return data;
}

/**
 * Stock out / sale.
 * Serialized: serialIds (qty = serial count).
 * Quantity-only: quantity (no serial rows).
 * Branch required. Customer optional — if set, sale/warranty is recorded.
 * Warranty requires serials (Warranty.serialNumber is mandatory).
 */
export const StockOutDto = z.preprocess(
  normalizeStockOutPayload,
  z
    .object({
      serialIds: z
        .array(z.string().cuid("Invalid serial ID"))
        .max(50)
        .optional(),
      quantity: z.coerce
        .number()
        .int("Quantity must be a whole number")
        .positive("Quantity must be greater than 0")
        .optional(),
      inventoryItemId: z.string().cuid("Invalid inventory item ID").optional(),
      customerId: z.string().cuid("Invalid customerId").optional(),
      branchId: z.string().min(1, "branchId is required"),
      soldAt: z.coerce.date().optional(),
      addWarranty: z.boolean().optional().default(false),
      warrantyMonths: z.coerce.number().int().min(1).max(120).optional(),
      warrantyStart: z.coerce.date().optional(),
      warrantyNotes: z.string().trim().max(500).optional().nullable(),
      reason: z.string().trim().max(500).optional().nullable(),
    })
    .superRefine((data, ctx) => {
      const serialCount = data.serialIds?.length ?? 0;
      const hasQty = data.quantity != null && data.quantity > 0;

      if (serialCount > 0 && hasQty) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "Provide either serial numbers or a quantity, not both",
          path: ["quantity"],
        });
      }
      if (serialCount === 0 && !hasQty) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "Select serial numbers or enter a quantity",
          path: ["quantity"],
        });
      }
      if (serialCount > 0 && new Set(data.serialIds).size !== serialCount) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "Duplicate serials are not allowed",
          path: ["serialIds"],
        });
      }
      if (data.addWarranty && !data.customerId) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "Customer is required when adding a warranty",
          path: ["customerId"],
        });
      }
      if (data.addWarranty && serialCount === 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message:
            "Warranty can only be added when removing stock by serial number",
          path: ["addWarranty"],
        });
      }
    }),
);
export type StockOutDtoType = z.infer<typeof StockOutDto>;

// ─── Serials ──────────────────────────────────────────────────────────────────

export const AddInventorySerialsDto = z.object({
  serialNumbers: serialNumbersField,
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
  inventoryItemId: z.string().cuid("Invalid inventoryItemId").optional(),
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

export const UpdateInventorySerialDto = z.object({
  serialNumber: z.string().trim().min(1).max(120),
});
export type UpdateInventorySerialDtoType = z.infer<
  typeof UpdateInventorySerialDto
>;

// ─── Params ───────────────────────────────────────────────────────────────────

export const IdParamDto = z.object({ id: z.string().cuid("Invalid ID") });
export type IdParamDtoType = z.infer<typeof IdParamDto>;

export const SerialIdParamDto = z.object({
  id: z.string().cuid("Invalid ID"),
  serialId: z.string().cuid("Invalid serial ID"),
});
export type SerialIdParamDtoType = z.infer<typeof SerialIdParamDto>;
