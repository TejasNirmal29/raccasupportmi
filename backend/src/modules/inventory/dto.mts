// src/modules/inventory/dto.mts

import { z } from "zod";

const nullableDescription = z.string().trim().max(1000).optional().nullable();
const optionalHsn = z.string().trim().max(80).optional().nullable();
const optionalGstRate = z.coerce.number().min(0).max(100).optional().nullable();
const defaultGstRate = z.preprocess(
  (value) => (value == null || value === "" ? 18 : value),
  z.coerce.number().min(0).max(100),
);
const optionalDefaultGstRate = z.preprocess(
  (value) =>
    value === undefined ? undefined : value == null || value === "" ? 18 : value,
  z.coerce.number().min(0).max(100).optional(),
);
const optionalWarrantyMonths = z.coerce.number().int().min(1).max(120).optional().nullable();

// ─── Create / Update item ─────────────────────────────────────────────────────

const optionalSku = z
  .string()
  .trim()
  .max(80)
  .optional()
  .nullable()
  .transform((v) => (v === undefined ? undefined : v || null));

export const CreateInventoryItemDto = z.object({
  sku: optionalSku,
  name: z.string().trim().min(1).max(200),
  description: nullableDescription,
  hsnSac: optionalHsn,
  unit: z.string().trim().max(40).optional().nullable(),
  unitPrice: z.coerce.number().min(0).optional().nullable(),
  purchasePrice: z.coerce.number().min(0).optional().nullable(),
  defaultGstRate,
  defaultWarrantyMonths: optionalWarrantyMonths,
  trackInventory: z.coerce.boolean().optional().default(false),
  /** When trackInventory is on: require serial numbers on stock in/out (default true). */
  requireSerialNumbers: z.coerce.boolean().optional().default(true),
  reorderLevel: z.coerce.number().min(0).optional().nullable(),
  isActive: z.coerce.boolean().optional().default(true),
  productCategoryId: z
    .string()
    .cuid("Invalid category ID")
    .optional()
    .nullable(),
});
export type CreateInventoryItemDtoType = z.infer<typeof CreateInventoryItemDto>;

export const UpdateInventoryItemDto = z
  .object({
    sku: optionalSku,
    name: z.string().trim().min(1).max(200).optional(),
    description: nullableDescription,
    hsnSac: optionalHsn,
    unit: z.string().trim().max(40).optional().nullable(),
    unitPrice: z.coerce.number().min(0).optional().nullable(),
    purchasePrice: z.coerce.number().min(0).optional().nullable(),
    defaultGstRate: optionalDefaultGstRate,
    defaultWarrantyMonths: optionalWarrantyMonths,
    trackInventory: z.coerce.boolean().optional(),
    requireSerialNumbers: z.coerce.boolean().optional(),
    reorderLevel: z.coerce.number().min(0).optional().nullable(),
    isActive: z.coerce.boolean().optional(),
    productCategoryId: z
      .string()
      .cuid("Invalid category ID")
      .optional()
      .nullable(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "At least one field must be provided",
  });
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
  trackInventory: z.coerce.boolean().optional(),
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

export const InventoryProductSearchQueryDto = z.object({
  q: z.string().trim().min(1).max(100),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});
export type InventoryProductSearchQueryDtoType = z.infer<
  typeof InventoryProductSearchQueryDto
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
      productId: z.string().cuid("Invalid inventory item ID").optional(),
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
  productId: z.string().cuid("Invalid productId").optional(),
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

// ─── Bulk product import ──────────────────────────────────────────────────────

const emptyToUndefined = (v: unknown) => {
  if (v === undefined || v === null) return undefined;
  if (typeof v === "string" && v.trim() === "") return undefined;
  return v;
};

const optionalSheetText = (max: number) =>
  z.preprocess(
    emptyToUndefined,
    z.string().trim().max(max).optional().nullable(),
  );

const optionalSheetNumber = z.preprocess(
  emptyToUndefined,
  z.coerce.number().min(0).optional().nullable(),
);

const optionalSheetWarranty = z.preprocess(
  emptyToUndefined,
  z.coerce.number().int().min(1).max(120).optional().nullable(),
);

/** Spreadsheet row — Product Name required. Always creates catalog-only products. */
export const BulkProductSheetRowSchema = z.object({
  name: z.string().trim().min(1).max(200),
  sku: optionalSheetText(80),
  hsnSac: optionalSheetText(80),
  unit: optionalSheetText(40),
  category: optionalSheetText(120),
  unitPrice: optionalSheetNumber,
  purchasePrice: optionalSheetNumber,
  defaultGstRate: z.preprocess(
    (value) => emptyToUndefined(value) ?? 18,
    z.coerce.number().min(0).max(100),
  ),
  defaultWarrantyMonths: optionalSheetWarranty,
  description: optionalSheetText(1000),
});
export type BulkProductSheetRowType = z.infer<typeof BulkProductSheetRowSchema>;

export const PRODUCT_SHEET_ALIASES: Record<string, string> = {
  name: "name",
  productname: "name",
  product: "name",
  itemname: "name",
  item: "name",
  sku: "sku",
  code: "sku",
  productsku: "sku",
  hsn: "hsnSac",
  hsnsac: "hsnSac",
  hsncode: "hsnSac",
  unit: "unit",
  uom: "unit",
  category: "category",
  productcategory: "category",
  categoryname: "category",
  unitprice: "unitPrice",
  sellingprice: "unitPrice",
  price: "unitPrice",
  purchaseprice: "purchasePrice",
  cost: "purchasePrice",
  defaultgstrate: "defaultGstRate",
  gst: "defaultGstRate",
  gstrate: "defaultGstRate",
  defaultgst: "defaultGstRate",
  defaultwarrantymonths: "defaultWarrantyMonths",
  warranty: "defaultWarrantyMonths",
  warrantymonths: "defaultWarrantyMonths",
  description: "description",
  desc: "description",
};

export interface BulkProductRowError {
  index: number;
  excelRow?: number;
  name: string | null;
  errors: string[];
}

export interface BulkProductCreateResult {
  totalSubmitted: number;
  totalCreated: number;
  totalFailed: number;
  created: Array<{ id: string; name: string; sku: string | null }>;
  failed: BulkProductRowError[];
}
