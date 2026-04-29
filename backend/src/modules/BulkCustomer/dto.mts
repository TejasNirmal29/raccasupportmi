// src/modules/customer/bulk/dto.mts
//
// Bulk import accepts an array of 1–500 customer objects in a single JSON body.
// Each row is validated individually so the caller gets per-row error detail
// instead of a single top-level failure.
//
// Field rules are identical to CreateCustomerDto — shared via the
// BulkCustomerRowSchema which is a strict superset of the single-create fields.
//
import { z } from "zod";

// ─── Reusable field builders (mirrors customer/dto.mts) ──────────────────────

const nameField = (label: string) =>
  z.string({ error: `${label} is required` }).min(2).max(100).trim();

const phoneField = z
  .string()
  .regex(/^[6-9]\d{9}$/, "Must be a valid 10-digit Indian mobile number");

const gstNumberField = z.string().regex(
  /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/,
  "Invalid GST number format (e.g. 22ABCDE1234F1Z5)",
);

const gmapLinkField = z
  .string()
  .url("Must be a valid URL")
  .refine(
    (v) => /maps\.google\.|goo\.gl\/maps|maps\.app\.goo\.gl|google\.[a-z]+\/maps/i.test(v),
    "Must be a Google Maps link",
  );

// ─── Single row schema ────────────────────────────────────────────────────────
//
// All fields match CreateCustomerDto exactly.
// `gstImageUrl` is intentionally excluded — bulk import is JSON-only,
// no file uploads. GST images can be attached later via PATCH.
//
// `productCategoryIds` is accepted but silently dropped when the resolved
// CustomerType.allowsProductCategory = false. The service layer enforces this.
//
export const BulkCustomerRowSchema = z.object({
  companyName:        nameField("Company name"),
  pocName:            nameField("POC name"),
  pocPhone:           phoneField,
  pocEmail:           z.email("Invalid email").toLowerCase().trim(),
  city:               nameField("City"),
  address:            z.string().min(2).max(300).trim().optional(),
  gmapLink:           gmapLinkField.optional(),
  gstNumber:          gstNumberField.optional(),
  categoryId:         z.string().cuid("Invalid category ID"),
  customerTypeId:     z.string().cuid("Invalid customer type ID"),
  productCategoryIds: z
    .array(z.string().cuid("Invalid product category ID"))
    .optional(),
});

export type BulkCustomerRowType = z.infer<typeof BulkCustomerRowSchema>;

// ─── Bulk payload schema ──────────────────────────────────────────────────────
//
// We accept the raw array at the top level.  Each element is validated with
// `safeParse` inside the service so errors are collected per-row.
// The outer schema just enforces the array shape and size guard.
//
export const BulkCreateCustomerDto = z.object({
  customers: z
    .array(z.unknown())
    .min(1,   "Provide at least 1 customer")
    .max(500, "Maximum 500 customers per request"),
});

export type BulkCreateCustomerDtoType = z.infer<typeof BulkCreateCustomerDto>;

// ─── Response shapes ──────────────────────────────────────────────────────────

export interface BulkRowError {
  /** 0-based index in the submitted array */
  index:   number;
  /** companyName from the raw payload (best-effort, may be missing) */
  company: string | null;
  errors:  string[];
}

export interface BulkCreateResult {
  totalSubmitted: number;
  totalCreated:   number;
  totalFailed:    number;
  /** successfully created customer IDs + names for quick confirmation */
  created: Array<{ id: string; customerId: string; companyName: string }>;
  /** per-row validation / DB errors */
  failed:  BulkRowError[];
}
