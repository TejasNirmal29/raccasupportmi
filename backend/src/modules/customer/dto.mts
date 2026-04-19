// src/modules/customer/dto.mts
import { z } from "zod";

const nameField = (label: string) =>
  z
    .string({ error: `${label} is required` })
    .min(2)
    .max(100)
    .trim();

const phoneField = z
  .string()
  .regex(/^[6-9]\d{9}$/, "Must be a valid 10-digit Indian mobile number");

const gstNumberField = z
  .string()
  .regex(
    /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/,
    "Invalid GST number",
  );

const booleanField = z.preprocess((val) => {
  if (["true", true, "1", 1].includes(val as never)) return true;
  if (["false", false, "0", 0].includes(val as never)) return false;
  return val;
}, z.boolean());

// ─── Create ──────────────────────────────────────────────────────────────────
export const CreateCustomerDto = z.object({
  companyName: nameField("Company name"),
  pocName: nameField("POC name"),
  pocPhone: phoneField,
  pocEmail: z.email("Invalid email").toLowerCase().trim(),
  city: nameField("City"),
  address: z.string().min(2).max(300).trim().optional(),
  gstNumber: gstNumberField.optional(),
  gstImageUrl: z.string().optional(),
  categoryId: z.string().cuid("Invalid category ID"),
});

export type CreateCustomerDtoType = z.infer<typeof CreateCustomerDto>;
export type CreateCustomerInputType = CreateCustomerDtoType;

// ─── Update ──────────────────────────────────────────────────────────────────
export const UpdateCustomerDto = z
  .object({
    companyName: nameField("Company name").optional(),
    pocName: nameField("POC name").optional(),
    pocPhone: phoneField.optional(),
    pocEmail: z.email("Invalid email").toLowerCase().trim().optional(),
    city: nameField("City").optional(),
    address: z.string().min(2).max(300).trim().optional(),
    gstNumber: gstNumberField.optional(),
    gstImageUrl: z.string().optional(),
    isActive: booleanField.optional(),
    categoryId: z.cuid("Invalid category ID").optional(),
  })
  .refine((d) => Object.keys(d).length > 0, {
    message: "At least one field must be provided",
  });

export type UpdateCustomerDtoType = z.infer<typeof UpdateCustomerDto>;

// ─── List query ──────────────────────────────────────────────────────────────
export const CustomerListQueryDto = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(10),
  search: z.string().trim().optional(),
  city: z.string().trim().optional(),
  categoryId: z.cuid().optional(),
  isActive: z
    .enum(["true", "false"])
    .transform((v) => v === "true")
    .optional(),
});

export type CustomerListQueryDtoType = z.infer<typeof CustomerListQueryDto>;

// ─── Param ───────────────────────────────────────────────────────────────────
export const IdParamDto = z.object({ id: z.string().cuid("Invalid ID") });
export type IdParamDtoType = z.infer<typeof IdParamDto>;

export const CustomerSearchQueryDto = z.object({
  q: z
    .string()
    .min(1)
    .max(100)
    .transform((v) => v.trim()),
  limit: z.coerce.number().int().min(1).max(50).default(10),
});
export type CustomerSearchQueryDtoType = z.infer<typeof CustomerSearchQueryDto>;
