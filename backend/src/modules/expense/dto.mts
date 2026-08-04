// src/modules/expense/dto.mts

import { z } from "zod";

// ─── Reusable primitives ──────────────────────────────────────────────────────

/** Accepts JSON booleans and query-string / multipart strings */
const booleanLike = z.preprocess((val) => {
  if (["true", true, "1", 1].includes(val as never)) return true;
  if (["false", false, "0", 0].includes(val as never)) return false;
  return val;
}, z.boolean());

/** ISO date string or Date instance → plain Date */
const dateField = z.preprocess(
  (v) =>
    typeof v === "string" || v instanceof Date ? new Date(v as string) : v,
  z.date({ error: "Must be a valid date" }),
);

/** Decimal string / number → positive number */
const amountField = z.preprocess(
  (v) => (typeof v === "string" ? parseFloat(v) : v),
  z
    .number({ error: "Amount must be a number" })
    .positive("Amount must be greater than 0")
    .max(9_999_999.99, "Amount must be less than 10,000,000"),
);

// ─── Domain constants ─────────────────────────────────────────────────────────

export const EXPENSE_CATEGORIES = [
  "LOGISTICS",
  "STATIONARY",
  "TRAVEL",
  "FOOD",
  "STAY",
  "OTHER",
] as const;

export const EXPENSE_STATUSES = ["PENDING", "APPROVED", "REJECTED"] as const;

export const APPROVAL_TAKEN_FROM_TYPES = ["ADMIN", "OTHER"] as const;

// ─── Create ──────────────────────────────────────────────────────────────────

export const CreateExpenseDto = z
  .object({
    // ── Core ──────────────────────────────────────────────────────────────────
    category: z.enum(EXPENSE_CATEGORIES, {
      error: `Category must be one of: ${EXPENSE_CATEGORIES.join(", ")}`,
    }),

    /** Required when category = OTHER */
    otherCategory: z.string().min(2).max(100).trim().optional(),

    spentAt: dateField,

    amount: amountField,

    description: z.string().min(2).max(1000).trim().optional(),

    // ── Logistics-only ────────────────────────────────────────────────────────
    customerName: z.string().min(1).max(200).trim().optional(),
    poNumber: z.string().min(1).max(100).trim().optional(),

    // ── Receipts — populated by upload middleware ──────────────────────────────
    receiptUrl: z.array(z.string()).default([]),

    // ── Pre-approval (Approval Taken From) ───────────────────────────────────
    //
    // ADMIN → approvalTakenFromId required, approvalTakenFromName must be absent
    // OTHER → approvalTakenFromName required, approvalTakenFromId must be absent
    approvalTakenFromType: z.enum(APPROVAL_TAKEN_FROM_TYPES, {
      error: "approvalTakenFromType must be ADMIN or OTHER",
    }),

    /** Required when approvalTakenFromType = ADMIN */
    approvalTakenFromId: z.string().cuid("Invalid approver ID").optional(),

    /** Required when approvalTakenFromType = OTHER */
    approvalTakenFromName: z
      .string()
      .min(2, "Approver name must be at least 2 characters")
      .max(200)
      .trim()
      .optional(),

    branchId: z.string().min(1, "Invalid branch ID").optional(),
  })
  .superRefine((data, ctx) => {
    // ── Category rules ────────────────────────────────────────────────────────
    if (data.category === "OTHER" && !data.otherCategory) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["otherCategory"],
        message: "otherCategory is required when category is OTHER",
      });
    }

    if (data.category === "LOGISTICS") {
      if (!data.customerName) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["customerName"],
          message: "customerName is required for LOGISTICS expenses",
        });
      }
      if (!data.poNumber) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["poNumber"],
          message: "poNumber is required for LOGISTICS expenses",
        });
      }
    }

    if (data.category !== "LOGISTICS") {
      if (data.customerName) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["customerName"],
          message: "customerName is only allowed for LOGISTICS expenses",
        });
      }
      if (data.poNumber) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["poNumber"],
          message: "poNumber is only allowed for LOGISTICS expenses",
        });
      }
    }

    // ── Approval taken from rules ─────────────────────────────────────────────
    if (data.approvalTakenFromType === "ADMIN") {
      if (!data.approvalTakenFromId) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["approvalTakenFromId"],
          message:
            "approvalTakenFromId is required when approvalTakenFromType is ADMIN",
        });
      }
      if (data.approvalTakenFromName) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["approvalTakenFromName"],
          message:
            "approvalTakenFromName must not be provided when approvalTakenFromType is ADMIN",
        });
      }
    }

    if (data.approvalTakenFromType === "OTHER") {
      if (!data.approvalTakenFromName) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["approvalTakenFromName"],
          message:
            "approvalTakenFromName is required when approvalTakenFromType is OTHER",
        });
      }
      if (data.approvalTakenFromId) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["approvalTakenFromId"],
          message:
            "approvalTakenFromId must not be provided when approvalTakenFromType is OTHER",
        });
      }
    }
  });

export type CreateExpenseDtoType = z.infer<typeof CreateExpenseDto>;

// ─── Update (own record, status must be PENDING; or LEVEL_1 admin) ────────────

export const UpdateExpenseDto = z
  .object({
    category: z.enum(EXPENSE_CATEGORIES).optional(),
    otherCategory: z.string().min(2).max(100).trim().nullable().optional(),
    spentAt: dateField.optional(),
    amount: amountField.optional(),
    description: z.string().min(2).max(1000).trim().nullable().optional(),
    customerName: z.string().min(1).max(200).trim().nullable().optional(),
    poNumber: z.string().min(1).max(100).trim().nullable().optional(),

    // Receipt replacement — upload middleware merges into req.body
    receiptUrl: z.array(z.string()).optional(),

    // Pre-approval fields — optional on update but validated if present
    approvalTakenFromType: z.enum(APPROVAL_TAKEN_FROM_TYPES).optional(),
    approvalTakenFromId: z
      .string()
      .cuid("Invalid approver ID")
      .nullable()
      .optional(),
    approvalTakenFromName: z
      .string()
      .min(2)
      .max(200)
      .trim()
      .nullable()
      .optional(),
  })
  .superRefine((data, ctx) => {
    // Must have at least one field
    const meaningful = Object.entries(data).filter(([, v]) => v !== undefined);
    if (meaningful.length === 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "At least one field must be provided for update",
      });
    }

    // If approvalTakenFromType is being updated, enforce mutual exclusion
    if (data.approvalTakenFromType === "ADMIN") {
      if (data.approvalTakenFromName) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["approvalTakenFromName"],
          message:
            "approvalTakenFromName must not be provided when approvalTakenFromType is ADMIN",
        });
      }
    }

    if (data.approvalTakenFromType === "OTHER") {
      if (data.approvalTakenFromId) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["approvalTakenFromId"],
          message:
            "approvalTakenFromId must not be provided when approvalTakenFromType is OTHER",
        });
      }
      if (
        data.approvalTakenFromName !== undefined &&
        !data.approvalTakenFromName
      ) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["approvalTakenFromName"],
          message:
            "approvalTakenFromName is required when approvalTakenFromType is OTHER",
        });
      }
    }
  });

export type UpdateExpenseDtoType = z.infer<typeof UpdateExpenseDto>;

// ─── Approve / Reject (LEVEL_1 admin only) ───────────────────────────────────

export const ApproveExpenseDto = z
  .object({
    status: z.enum(["APPROVED", "REJECTED"], {
      error: "Status must be APPROVED or REJECTED",
    }),
    rejectionReason: z.string().min(5).max(500).trim().optional(),
  })
  .superRefine((data, ctx) => {
    if (data.status === "REJECTED" && !data.rejectionReason) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["rejectionReason"],
        message: "rejectionReason is required when rejecting an expense",
      });
    }
  });

export type ApproveExpenseDtoType = z.infer<typeof ApproveExpenseDto>;

// ─── List query (admin — sees all) ───────────────────────────────────────────

export const ExpenseListQueryDto = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(10),
  status: z.enum(EXPENSE_STATUSES).optional(),
  category: z.enum(EXPENSE_CATEGORIES).optional(),
  submitterType: z.enum(["USER", "TECHNICIAN"]).optional(),
  submittedByUserId: z.string().cuid("Invalid user ID").optional(),
  submittedByTechId: z.string().cuid("Invalid technician ID").optional(),
  approvalTakenFromType: z.enum(APPROVAL_TAKEN_FROM_TYPES).optional(),
  dateFrom: z
    .string()
    .transform((v) => new Date(v))
    .optional(),
  dateTo: z
    .string()
    .transform((v) => new Date(v))
    .optional(),
  search: z.string().trim().optional(),
  branchId: z.string().trim().optional(),
});

export type ExpenseListQueryDtoType = z.infer<typeof ExpenseListQueryDto>;

// ─── My expenses query (technician / admin sees own) ─────────────────────────

export const MyExpenseListQueryDto = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(10),
  status: z.enum(EXPENSE_STATUSES).optional(),
  category: z.enum(EXPENSE_CATEGORIES).optional(),
  dateFrom: z
    .string()
    .transform((v) => new Date(v))
    .optional(),
  dateTo: z
    .string()
    .transform((v) => new Date(v))
    .optional(),
  search: z.string().trim().optional(),
  branchId: z.string().trim().optional(),
});

export type MyExpenseListQueryDtoType = z.infer<typeof MyExpenseListQueryDto>;

// ─── ID param ────────────────────────────────────────────────────────────────

export const IdParamDto = z.object({ id: z.string().cuid("Invalid ID") });
export type IdParamDtoType = z.infer<typeof IdParamDto>;
