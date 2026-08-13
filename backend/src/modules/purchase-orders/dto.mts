// src/modules/purchase-orders/dto.mts

import { z } from "zod";
import { PurchaseOrderStatus } from "@prisma/client.ts";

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

const addressFields = {
  billingCompanyName: optionalText(200),
  billingContactName: optionalText(120),
  billingPhone: optionalText(30),
  billingAddress: optionalText(500),
  billingCity: optionalText(100),
  billingState: optionalText(100),
  billingPincode: optionalText(12),
  billingGstNumber: optionalText(20),
};

const lineItemSchema = z.object({
  sortOrder: z.coerce.number().int().min(0).optional(),
  lineType: z.enum(["PRODUCT", "CONFIG"]).default("PRODUCT"),
  description: z.string().trim().min(1).max(10000),
  sku: optionalText(50),
  uom: optionalText(20),
  hsnSac: optionalText(20),
  quantity: decimalField("Quantity", 0.01),
  unitPrice: decimalField("Unit price"),
  discountPercent: decimalField("Discount percent").max(100).default(0),
  gstRate: decimalField("GST rate").max(100).default(0),
});

// ─── Purchase order ───────────────────────────────────────────────────────────

export const CreatePurchaseOrderDto = z
  .object({
    vendorId: z.string().cuid("Invalid vendor ID"),
    branchId: z.string().min(1).optional(),
    issueDate: z.coerce.date(),
    validUntil: z.coerce.date(),
    placeOfSupply: optionalText(100),
    terms: optionalText(12000),
    notes: optionalText(2000),
    ...addressFields,
    lineItems: z.array(lineItemSchema).min(1),
  })
  .refine((d) => d.validUntil >= d.issueDate, {
    message: "Valid until must be on or after issue date",
    path: ["validUntil"],
  });
export type CreatePurchaseOrderDtoType = z.infer<typeof CreatePurchaseOrderDto>;

export const UpdatePurchaseOrderDto = z
  .object({
    vendorId: z.string().cuid("Invalid vendor ID").optional(),
    branchId: z.string().min(1).optional(),
    issueDate: z.coerce.date().optional(),
    validUntil: z.coerce.date().optional(),
    placeOfSupply: optionalText(100),
    terms: optionalText(12000),
    notes: optionalText(2000),
    ...addressFields,
    lineItems: z.array(lineItemSchema).min(1).optional(),
    status: z
      .nativeEnum(PurchaseOrderStatus)
      .refine(
        (s) => s === PurchaseOrderStatus.DRAFT || s === PurchaseOrderStatus.SENT,
        { message: "Only DRAFT or SENT status can be set via update" },
      )
      .optional(),
  })
  .refine((d) => Object.keys(d).length > 0, {
    message: "At least one field must be provided",
  })
  .refine(
    (d) => {
      if (d.issueDate == null || d.validUntil == null) return true;
      return d.validUntil >= d.issueDate;
    },
    { message: "Valid until must be on or after issue date", path: ["validUntil"] },
  );
export type UpdatePurchaseOrderDtoType = z.infer<typeof UpdatePurchaseOrderDto>;

export const PurchaseOrderListQueryDto = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(25),
  search: z.string().trim().optional(),
  status: z.nativeEnum(PurchaseOrderStatus).optional(),
  vendorId: z.string().cuid("Invalid vendor ID").optional(),
  branchId: z.string().min(1).optional(),
});
export type PurchaseOrderListQueryDtoType = z.infer<
  typeof PurchaseOrderListQueryDto
>;

export const IdParamDto = z.object({ id: z.string().cuid("Invalid ID") });
export type IdParamDtoType = z.infer<typeof IdParamDto>;

export const PurchaseOrderTransitionDto = z.object({
  notes: optionalText(2000),
});
export type PurchaseOrderTransitionDtoType = z.infer<
  typeof PurchaseOrderTransitionDto
>;

export const ReceivePurchaseOrderDto = z.object({
  notes: optionalText(2000),
  /** Optional per-line overrides; defaults to receiving full PO line quantities by SKU. */
  lines: z
    .array(
      z.object({
        lineItemId: z.string().cuid().optional(),
        sku: z.string().trim().min(1).max(50).optional(),
        quantity: decimalField("Quantity", 0.01),
      }),
    )
    .optional(),
});
export type ReceivePurchaseOrderDtoType = z.infer<
  typeof ReceivePurchaseOrderDto
>;

export const CreateFromQuotationDto = z.object({
  quotationId: z.string().cuid("Invalid quotation ID"),
  vendorId: z.string().cuid("Invalid vendor ID"),
  branchId: z.string().min(1).optional(),
});
export type CreateFromQuotationDtoType = z.infer<typeof CreateFromQuotationDto>;

// ─── Vendor ───────────────────────────────────────────────────────────────────

const vendorCodeField = z
  .string()
  .trim()
  .transform((v) => v.toUpperCase())
  .refine((v) => /^[A-Z0-9-]{2,20}$/.test(v), {
    message: "Vendor code must be 2-20 uppercase alphanumeric characters",
  });

/** Trim, drop empties, dedupe case-insensitively (keep first casing), max 30. */
export function normalizeVendorLabelList(
  values: unknown,
  fieldLabel: string,
): string[] {
  const raw = Array.isArray(values)
    ? values
    : typeof values === "string"
      ? values.split(/[,;|]/)
      : [];
  const out: string[] = [];
  const seen = new Set<string>();
  for (const item of raw) {
    const text = String(item ?? "").trim();
    if (!text) continue;
    if (text.length > 120) {
      throw new Error(`${fieldLabel} entries must be at most 120 characters`);
    }
    const key = text.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(text);
    if (out.length > 30) {
      throw new Error(`${fieldLabel}: at most 30 entries allowed`);
    }
  }
  return out;
}

const vendorLabelListField = (fieldLabel: string) =>
  z
    .union([z.array(z.string()), z.string()])
    .transform((val, ctx) => {
      try {
        return normalizeVendorLabelList(val, fieldLabel);
      } catch (err) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: err instanceof Error ? err.message : `Invalid ${fieldLabel}`,
        });
        return z.NEVER;
      }
    })
    .refine((arr) => arr.length >= 1, {
      message: `At least one ${fieldLabel.toLowerCase()} is required`,
    });

export const CreateVendorDto = z.object({
  name: z.string().trim().min(1).max(200),
  code: vendorCodeField.optional().nullable(),
  contactName: optionalText(120),
  phone: optionalText(30),
  email: optionalText(120),
  gstNumber: optionalText(20),
  address: optionalText(500),
  city: optionalText(100),
  state: optionalText(100),
  pincode: optionalText(12),
  services: vendorLabelListField("Services"),
  brands: vendorLabelListField("Brands"),
});
export type CreateVendorDtoType = z.infer<typeof CreateVendorDto>;

/** Spreadsheet row — name, services, brands required. Code is always auto-generated. */
export const BulkVendorSheetRowSchema = z.object({
  name: z.string().trim().min(1).max(200),
  contactName: optionalText(120),
  phone: optionalText(30),
  email: optionalText(120),
  gstNumber: optionalText(20),
  address: optionalText(500),
  city: optionalText(100),
  state: optionalText(100),
  pincode: optionalText(12),
  services: vendorLabelListField("Services"),
  brands: vendorLabelListField("Brands"),
});
export type BulkVendorSheetRowType = z.infer<typeof BulkVendorSheetRowSchema>;

export const VENDOR_SHEET_ALIASES: Record<string, string> = {
  name: "name",
  vendorname: "name",
  vendor: "name",
  contactname: "contactName",
  contact: "contactName",
  contactperson: "contactName",
  phone: "phone",
  mobile: "phone",
  email: "email",
  gstnumber: "gstNumber",
  gst: "gstNumber",
  gstin: "gstNumber",
  address: "address",
  city: "city",
  state: "state",
  pincode: "pincode",
  pin: "pincode",
  pincodezip: "pincode",
  services: "services",
  service: "services",
  brands: "brands",
  brand: "brands",
};

export interface BulkVendorRowError {
  index: number;
  /** 1-based Excel row number when available. */
  excelRow?: number;
  name: string | null;
  errors: string[];
}

export interface BulkVendorCreateResult {
  totalSubmitted: number;
  totalCreated: number;
  totalFailed: number;
  created: Array<{ id: string; name: string; code: string | null }>;
  failed: BulkVendorRowError[];
}

export const UpdateVendorDto = z.object({
  name: z.string().trim().min(1).max(200).optional(),
  contactName: optionalText(120),
  phone: optionalText(30),
  email: optionalText(120),
  gstNumber: optionalText(20),
  address: optionalText(500),
  city: optionalText(100),
  state: optionalText(100),
  pincode: optionalText(12),
  services: vendorLabelListField("Services").optional(),
  brands: vendorLabelListField("Brands").optional(),
  isActive: z.boolean().optional(),
});
export type UpdateVendorDtoType = z.infer<typeof UpdateVendorDto>;

export const VendorListQueryDto = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(25),
  search: z.string().trim().optional(),
  isActive: z.coerce.boolean().optional(),
});
export type VendorListQueryDtoType = z.infer<typeof VendorListQueryDto>;

export const VendorIdParamDto = z.object({ id: z.string().cuid("Invalid ID") });
export type VendorIdParamDtoType = z.infer<typeof VendorIdParamDto>;
