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
  billingAddress: optionalText(2000),
  billingCity: optionalText(100),
  billingState: optionalText(100),
  billingPincode: optionalText(12),
  billingGstNumber: optionalText(20),
  shippingSameAsBilling: z.boolean().optional(),
  shippingCompanyName: optionalText(200),
  shippingAddress: optionalText(2000),
  shippingCity: optionalText(100),
  shippingState: optionalText(100),
  shippingPincode: optionalText(12),
};

const lineItemSchema = z.object({
  sortOrder: z.coerce.number().int().min(0).optional(),
  lineType: z.enum(["PRODUCT", "CONFIG"]).default("PRODUCT"),
  description: z.string().trim().min(1).max(20000),
  sku: optionalText(50),
  uom: optionalText(20),
  hsnSac: optionalText(50),
  quantity: decimalField("Quantity", 0.01),
  unitPrice: decimalField("Unit price"),
  discountPercent: decimalField("Discount percent").max(100).default(0),
  gstRate: z.preprocess(
    (value) => (value == null || value === "" ? 18 : value),
    decimalField("GST rate").max(100),
  ),
  productId: z.string().cuid("Invalid product ID").optional().nullable(),
});

const poTermsCategorySchema = z
  .string()
  .regex(
    /^(GENERAL|[A-Z][A-Z0-9_]{0,39})$/,
    "Invalid terms category",
  )
  .nullable()
  .optional();

// ─── Purchase order ───────────────────────────────────────────────────────────

export const CreatePurchaseOrderDto = z
  .object({
    vendorId: z.string().cuid("Invalid vendor ID"),
    branchId: z.string().min(1).optional(),
    gstEnabled: z.boolean().optional(),
    showSkuHsn: z.boolean().optional(),
    showDiscount: z.boolean().optional(),
    issueDate: z.coerce.date(),
    validUntil: z.coerce.date(),
    placeOfSupply: optionalText(100),
    termsCategory: poTermsCategorySchema,
    terms: optionalText(12000),
    notes: optionalText(2000),
  ...addressFields,
  fromName: optionalText(120),
  fromTitle: optionalText(120),
  fromPhone: optionalText(30),
  fromEmail: optionalText(120),
  lineItems: z.array(lineItemSchema).min(1),
  })
  .refine((d) => d.validUntil >= d.issueDate, {
    message: "Valid until must be on or after issue date",
    path: ["validUntil"],
  })
  .superRefine((d, ctx) => {
    if (d.showSkuHsn !== true) return;
    d.lineItems.forEach((item, idx) => {
      if (!(item.hsnSac?.trim() || item.sku?.trim())) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "SKU / HSN is required when Show SKU / HSN is enabled",
          path: ["lineItems", idx, "hsnSac"],
        });
      }
    });
  });
export type CreatePurchaseOrderDtoType = z.infer<typeof CreatePurchaseOrderDto>;

export const UpdatePurchaseOrderDto = z
  .object({
    vendorId: z.string().cuid("Invalid vendor ID").optional(),
    branchId: z.string().min(1).optional(),
    gstEnabled: z.boolean().optional(),
    showSkuHsn: z.boolean().optional(),
    showDiscount: z.boolean().optional(),
    issueDate: z.coerce.date().optional(),
    validUntil: z.coerce.date().optional(),
    placeOfSupply: optionalText(100),
    termsCategory: poTermsCategorySchema,
    terms: optionalText(12000),
    notes: optionalText(2000),
  ...addressFields,
  fromName: optionalText(120),
  fromTitle: optionalText(120),
  fromPhone: optionalText(30),
  fromEmail: optionalText(120),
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

const INDIAN_MOBILE = /^[6-9]\d{9}$/;
const GSTIN =
  /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;

function normalizeMobileInput(v: unknown): string | null | undefined {
  if (v === undefined) return undefined;
  if (v == null) return null;
  let digits = String(v).replace(/\D/g, "");
  if (!digits) return null;
  if (digits.startsWith("91") && digits.length === 12) digits = digits.slice(2);
  else if (digits.startsWith("0") && digits.length === 11) {
    digits = digits.slice(1);
  }
  return digits;
}

const optionalEmail = z.preprocess(
  (v) => {
    if (v === undefined) return undefined;
    if (v == null || (typeof v === "string" && v.trim() === "")) return null;
    return String(v).trim().toLowerCase();
  },
  z
    .string()
    .email("Enter a valid email address")
    .max(120)
    .nullable()
    .optional(),
);

const requiredEmail = z
  .string()
  .trim()
  .min(1, "Primary email is required")
  .max(120)
  .email("Enter a valid email address")
  .transform((v) => v.toLowerCase());

const requiredPhone = z.preprocess(
  (v) => {
    if (v === undefined) return undefined;
    return normalizeMobileInput(v) ?? "";
  },
  z
    .string()
    .regex(INDIAN_MOBILE, "Enter a valid 10-digit Indian mobile number"),
);

const optionalPhone = z.preprocess(
  (v) => normalizeMobileInput(v),
  z
    .string()
    .regex(INDIAN_MOBILE, "Enter a valid 10-digit Indian mobile number")
    .nullable()
    .optional(),
);

const optionalGstin = z.preprocess(
  (v) => {
    if (v === undefined) return undefined;
    if (v == null || String(v).trim() === "") return null;
    return String(v).replace(/\s/g, "").toUpperCase();
  },
  z
    .string()
    .regex(GSTIN, "Enter a valid 15-character GSTIN (e.g. 27AAAAA0000A1Z5)")
    .nullable()
    .optional(),
);

const optionalPincode = z.preprocess(
  (v) => {
    if (v === undefined) return undefined;
    if (v == null || String(v).trim() === "") return null;
    return String(v).replace(/\D/g, "");
  },
  z.string().regex(/^\d{6}$/, "PIN code must be 6 digits").nullable().optional(),
);

function refineDistinctContacts(
  d: {
    phone?: string | null;
    secondaryPhone?: string | null;
    email?: string | null;
    secondaryEmail?: string | null;
  },
  ctx: z.RefinementCtx,
) {
  if (d.phone && d.secondaryPhone && d.phone === d.secondaryPhone) {
    ctx.addIssue({
      code: "custom",
      path: ["secondaryPhone"],
      message: "Secondary contact must be different from primary",
    });
  }
  const primaryEmail = d.email?.toLowerCase();
  const secondaryEmail = d.secondaryEmail?.toLowerCase();
  if (primaryEmail && secondaryEmail && primaryEmail === secondaryEmail) {
    ctx.addIssue({
      code: "custom",
      path: ["secondaryEmail"],
      message: "Secondary email must be different from primary",
    });
  }
}

export const CreateVendorDto = z
  .object({
    name: z.string().trim().min(2, "Vendor name is required").max(200),
    code: vendorCodeField.optional().nullable(),
    contactName: optionalText(120),
    phone: requiredPhone,
    secondaryPhone: optionalPhone,
    email: requiredEmail,
    secondaryEmail: optionalEmail,
    gstNumber: optionalGstin,
    address: optionalText(500),
    city: optionalText(100),
    state: optionalText(100),
    pincode: optionalPincode,
    services: vendorLabelListField("Services"),
    brands: vendorLabelListField("Brands"),
  })
  .superRefine(refineDistinctContacts);
export type CreateVendorDtoType = z.infer<typeof CreateVendorDto>;

/** Spreadsheet row — name, services, brands required. Code is always auto-generated. */
export const BulkVendorSheetRowSchema = z
  .object({
    name: z.string().trim().min(2).max(200),
    contactName: optionalText(120),
    phone: optionalPhone,
    secondaryPhone: optionalPhone,
    email: optionalEmail,
    secondaryEmail: optionalEmail,
    gstNumber: optionalGstin,
    address: optionalText(500),
    city: optionalText(100),
    state: optionalText(100),
    pincode: optionalPincode,
    services: vendorLabelListField("Services"),
    brands: vendorLabelListField("Brands"),
  })
  .superRefine(refineDistinctContacts);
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
  primaryphone: "phone",
  primarycontact: "phone",
  primarycontactno: "phone",
  secondaryphone: "secondaryPhone",
  secondarycontact: "secondaryPhone",
  secondarycontactno: "secondaryPhone",
  email: "email",
  primaryemail: "email",
  secondaryemail: "secondaryEmail",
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

export const UpdateVendorDto = z
  .object({
    name: z.string().trim().min(2).max(200).optional(),
    contactName: optionalText(120),
    // Optional on update so legacy vendors without phone/email remain editable.
    phone: optionalPhone,
    secondaryPhone: optionalPhone,
    email: optionalEmail,
    secondaryEmail: optionalEmail,
    gstNumber: optionalGstin,
    address: optionalText(500),
    city: optionalText(100),
    state: optionalText(100),
    pincode: optionalPincode,
    services: vendorLabelListField("Services").optional(),
    brands: vendorLabelListField("Brands").optional(),
    isActive: z.boolean().optional(),
  })
  .superRefine(refineDistinctContacts);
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

export const UpdatePurchaseOrderTermsSettingsDto = z.object({
  poDefaultTerms: optionalText(12000),
  poTermsPresets: z
    .record(
      z
        .string()
        .regex(/^(?!GENERAL$)[A-Z][A-Z0-9_]{0,39}$/, "Invalid category key"),
      optionalText(12000),
    )
    .superRefine((presets, ctx) => {
      if (Object.keys(presets).length > 30) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "At most 30 category presets are allowed",
        });
      }
    })
    .nullable()
    .optional(),
});
export type UpdatePurchaseOrderTermsSettingsDtoType = z.infer<
  typeof UpdatePurchaseOrderTermsSettingsDto
>;
