// src/modules/customer/dto.mts
import { z } from "zod";

// ─── Reusable field builders ──────────────────────────────────────────────────

const nameField = (label: string) =>
  z
    .string({ error: `${label} is required` })
    .min(2)
    .max(100)
    .trim();

const optionalNameField = z.preprocess(
  (v) => {
    if (v === undefined) return undefined;
    if (v == null || String(v).trim() === "") return null;
    return String(v).trim();
  },
  z.string().min(2).max(100).nullable().optional(),
);

const phoneField = z
  .string()
  .regex(/^[6-9]\d{9}$/, "Must be a valid 10-digit Indian mobile number");

const optionalPhoneField = z.preprocess(
  (v) => {
    if (v === undefined) return undefined;
    if (v == null || String(v).trim() === "") return null;
    return String(v).trim();
  },
  z
    .string()
    .regex(/^[6-9]\d{9}$/, "Must be a valid 10-digit Indian mobile number")
    .nullable()
    .optional(),
);

const optionalEmailField = z.preprocess(
  (v) => {
    if (v === undefined) return undefined;
    if (v == null || String(v).trim() === "") return null;
    return String(v).trim().toLowerCase();
  },
  z.email("Invalid email").nullable().optional(),
);

function refineDistinctPocContacts(
  d: {
    pocPhone?: string | null;
    secondaryPocPhone?: string | null;
    pocEmail?: string | null;
    secondaryPocEmail?: string | null;
  },
  ctx: z.RefinementCtx,
) {
  if (
    d.pocPhone &&
    d.secondaryPocPhone &&
    d.pocPhone === d.secondaryPocPhone
  ) {
    ctx.addIssue({
      code: "custom",
      path: ["secondaryPocPhone"],
      message: "Secondary contact must be different from primary",
    });
  }
  const primaryEmail = d.pocEmail?.toLowerCase();
  const secondaryEmail = d.secondaryPocEmail?.toLowerCase();
  if (primaryEmail && secondaryEmail && primaryEmail === secondaryEmail) {
    ctx.addIssue({
      code: "custom",
      path: ["secondaryPocEmail"],
      message: "Secondary email must be different from primary",
    });
  }
}

function refineSecondaryPocName(
  d: {
    secondaryPocName?: string | null;
    secondaryPocPhone?: string | null;
    secondaryPocEmail?: string | null;
  },
  ctx: z.RefinementCtx,
) {
  if ((d.secondaryPocPhone || d.secondaryPocEmail) && !d.secondaryPocName) {
    ctx.addIssue({
      code: "custom",
      path: ["secondaryPocName"],
      message: "Enter the secondary contact name when adding a number or email",
    });
  }
}

const gstNumberField = z
  .string()
  .regex(
    /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/,
    "Invalid GST number",
  );

const optionalGstNumberField = z.preprocess(
  (v) => {
    if (v === undefined || v === null || typeof v !== "string") return v;
    const trimmed = v.trim();
    return trimmed === "" ? null : trimmed.toUpperCase();
  },
  gstNumberField.nullable().optional(),
);

// Works for both JSON booleans and query-string / multipart strings
const booleanField = z.preprocess((val) => {
  if (["true", true, "1", 1].includes(val as never)) return true;
  if (["false", false, "0", 0].includes(val as never)) return false;
  return val;
}, z.boolean());

// Google Maps URL — accepts short links (maps.app.goo.gl) and full maps.google.com / goo.gl
const gmapLinkField = z
  .string()
  .url("Must be a valid URL")
  .refine(
    (v) =>
      /maps\.google\.|goo\.gl\/maps|maps\.app\.goo\.gl|google\.[a-z]+\/maps/i.test(
        v,
      ),
    "Must be a Google Maps link",
  );

// ─── Create ──────────────────────────────────────────────────────────────────
export const CreateCustomerDto = z
  .object({
    companyName: nameField("Company name"),
    pocName: nameField("POC name"),
    pocPhone: optionalPhoneField,
    secondaryPocName: optionalNameField,
    secondaryPocPhone: optionalPhoneField,
    pocEmail: z.email("Invalid email").toLowerCase().trim(),
    secondaryPocEmail: optionalEmailField,
    city: nameField("City"),
    address: z.string().min(2).max(300).trim().optional(),

    gmapLink: gmapLinkField.optional(),

    gstNumber: optionalGstNumberField,
    gstImageUrl: z.string().optional(),

    categoryId: z.cuid("Invalid category ID"),
    customerTypeId: z.cuid("Invalid customer type ID"),

    // Only meaningful when the resolved CustomerType.allowsProductCategory = true.
    // The service enforces this — the DTO accepts the array and the service decides
    // whether to persist it or ignore/clear it.
    productCategoryIds: z.array(z.cuid("Invalid product category ID")).optional(),
    homeBranchId: z
      .string()
      .min(1, "Invalid home branch ID")
      .optional()
      .nullable(),
    isActive: booleanField.optional().default(true),
  })
  .superRefine((data, ctx) => {
    refineDistinctPocContacts(data, ctx);
    refineSecondaryPocName(data, ctx);
  });

export type CreateCustomerDtoType = z.infer<typeof CreateCustomerDto>;
export type CreateCustomerInputType = CreateCustomerDtoType;

// ─── Update ──────────────────────────────────────────────────────────────────
export const UpdateCustomerDto = z
  .object({
    companyName: nameField("Company name").optional(),
    pocName: nameField("POC name").optional(),
    pocPhone: optionalPhoneField,
    secondaryPocName: optionalNameField,
    secondaryPocPhone: optionalPhoneField,
    pocEmail: z.email("Invalid email").toLowerCase().trim().optional(),
    secondaryPocEmail: optionalEmailField,
    city: nameField("City").optional(),
    address: z.string().min(2).max(300).trim().optional(),

    gmapLink: gmapLinkField.optional(),
    portalEnabled: booleanField.optional(),

    gstNumber: optionalGstNumberField,
    gstImageUrl: z.string().optional(),
    isActive: booleanField.optional(),
    categoryId: z.cuid("Invalid category ID").optional(),
    customerTypeId: z.cuid("Invalid customer type ID").optional(),

    // Pass an array of CUIDs to replace all linked product categories (set semantics).
    // Pass [] to clear all product categories.
    // Ignored (and cleared) by the service when the resolved CustomerType has
    // allowsProductCategory = false.
    productCategoryIds: z
      .array(z.cuid("Invalid product category ID"))
      .max(20)
      .optional(),
    homeBranchId: z
      .string()
      .min(1, "Invalid home branch ID")
      .optional()
      .nullable(),
  })
  .refine((d) => Object.keys(d).length > 0, {
    message: "At least one field must be provided",
  })
  .superRefine(refineDistinctPocContacts);

export type UpdateCustomerDtoType = z.infer<typeof UpdateCustomerDto>;

// ─── List query ──────────────────────────────────────────────────────────────
export const CustomerListQueryDto = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(10),
  search: z.string().trim().optional(),
  city: z.string().trim().optional(),
  categoryId: z.cuid().optional(),
  customerTypeId: z.cuid().optional(),
  isActive: z
    .enum(["true", "false"])
    .transform((v) => v === "true")
    .optional(),
  // ADD:
  pocPhone: z.string().trim().optional(),
  pocEmail: z.string().trim().toLowerCase().optional(),
  gstNumber: z.string().trim().optional(),
});

export type CustomerListQueryDtoType = z.infer<typeof CustomerListQueryDto>;

// ─── Param ───────────────────────────────────────────────────────────────────
export const IdParamDto = z.object({ id: z.string().cuid("Invalid ID") });
export type IdParamDtoType = z.infer<typeof IdParamDto>;

// Public status-link slug — base64url tokens (12 chars) or hex-backfilled slugs
export const PublicSlugParamDto = z.object({
  slug: z
    .string()
    .min(8)
    .max(64)
    .regex(/^[A-Za-z0-9_-]+$/, "Invalid status link"),
});
export type PublicSlugParamDtoType = z.infer<typeof PublicSlugParamDto>;

// ─── Search ──────────────────────────────────────────────────────────────────
export const CustomerSearchQueryDto = z.object({
  q: z
    .string()
    .min(1)
    .max(100)
    .transform((v) => v.trim()),
  limit: z.coerce.number().int().min(1).max(50).default(10),
});
export type CustomerSearchQueryDtoType = z.infer<typeof CustomerSearchQueryDto>;
