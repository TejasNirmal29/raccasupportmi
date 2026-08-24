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

export const EXPENSE_STATUSES = [
  "PENDING",
  "DRAFT",
  "PENDING_BRANCH_HEAD",
  "PENDING_SUPER_ADMIN",
  "QUERY_RAISED",
  "RESUBMITTED",
  "APPROVED",
  "REJECTED",
  "CANCELLED",
  "PENDING_ASSIGNEE",
  "PENDING_PAYMENT",
  "PAID",
  "CLOSED",
] as const;

export const APPROVAL_TAKEN_FROM_TYPES = ["ADMIN", "OTHER"] as const;

export const EXPENSE_ASSIGNEE_TYPES = ["USER", "TECHNICIAN"] as const;

export const EXPENSE_PAYMENT_METHODS = [
  "BANK_TRANSFER",
  "UPI",
  "CHEQUE",
  "CASH",
  "OTHER",
] as const;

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

    // ── Offline Approval Taken From (optional label) ─────────────────────────
    approvalTakenFromType: z
      .enum(APPROVAL_TAKEN_FROM_TYPES, {
        error: "approvalTakenFromType must be ADMIN or OTHER",
      })
      .optional()
      .default("OTHER"),

    approvalTakenFromId: z.string().cuid("Invalid approver ID").optional(),

    approvalTakenFromName: z
      .string()
      .min(2, "Approver name must be at least 2 characters")
      .max(200)
      .trim()
      .optional(),

    // First assignee (required when submitting)
    assigneeType: z.enum(EXPENSE_ASSIGNEE_TYPES).optional(),
    assigneeId: z.string().cuid("Invalid assignee ID").optional(),

    branchId: z.string().min(1, "Invalid branch ID").optional(),

    /** When true, save as DRAFT instead of submitting into the approval chain. */
    asDraft: booleanLike.optional().default(false),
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

    // ── Approval taken from rules (optional offline label) ───────────────────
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

    if (data.approvalTakenFromType === "OTHER" && data.approvalTakenFromId) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["approvalTakenFromId"],
        message:
          "approvalTakenFromId must not be provided when approvalTakenFromType is OTHER",
      });
    }

    // First assignee required when submitting (not draft)
    if (!data.asDraft) {
      if (!data.assigneeType) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["assigneeType"],
          message: "Select the first person to review this expense",
        });
      }
      if (!data.assigneeId) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["assigneeId"],
          message: "Select the first person to review this expense",
        });
      }
    }
  });

export type CreateExpenseDtoType = z.infer<typeof CreateExpenseDto>;

// ─── Update (own record, first-review; submitter / first approver / System Admin) ─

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

    // Reassign first reviewer (draft / pending-assignee edits)
    assigneeType: z.enum(EXPENSE_ASSIGNEE_TYPES).optional(),
    assigneeId: z.string().cuid("Invalid assignee ID").optional(),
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

    if (
      (data.assigneeType && !data.assigneeId) ||
      (!data.assigneeType && data.assigneeId)
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["assigneeId"],
        message: "assigneeType and assigneeId must be provided together",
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
  pendingMyAction: booleanLike.optional(),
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
  pendingMyAction: booleanLike.optional(),
});

export type MyExpenseListQueryDtoType = z.infer<typeof MyExpenseListQueryDto>;

// ─── ID param ────────────────────────────────────────────────────────────────

export const IdParamDto = z.object({ id: z.string().cuid("Invalid ID") });
export type IdParamDtoType = z.infer<typeof IdParamDto>;

export const CreateExpenseCommentDto = z.object({
  body: z.string().trim().min(1).max(2000),
});
export type CreateExpenseCommentDtoType = z.infer<
  typeof CreateExpenseCommentDto
>;

export const SubmitExpenseDto = z.preprocess(
  (v) => v ?? {},
  z.object({
    note: z.string().trim().min(1).max(1000).optional(),
    assigneeType: z.enum(EXPENSE_ASSIGNEE_TYPES).optional(),
    assigneeId: z.string().cuid("Invalid assignee ID").optional(),
  }),
);
export type SubmitExpenseDtoType = z.infer<typeof SubmitExpenseDto>;

export const AssigneeSearchQueryDto = z.object({
  q: z.string().trim().min(1).max(100).optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});
export type AssigneeSearchQueryDtoType = z.infer<typeof AssigneeSearchQueryDto>;

export const AcceptExpenseDto = z.preprocess(
  (v) => v ?? {},
  z
    .object({
      note: z.string().trim().min(1).max(500).optional(),
      /**
       * FULL = approve claimed amount; CUSTOM = approve a lower/equal amount
       * (approvedAmount required when CUSTOM).
       */
      approveMode: z.enum(["FULL", "CUSTOM"]).default("FULL"),
      approvedAmount: amountField.optional(),
    })
    .superRefine((data, ctx) => {
      if (data.approveMode === "CUSTOM" && data.approvedAmount == null) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "Enter the approved amount",
          path: ["approvedAmount"],
        });
      }
    }),
);
export type AcceptExpenseDtoType = z.infer<typeof AcceptExpenseDto>;

export const ForwardExpenseDto = z.object({
  assigneeType: z.enum(EXPENSE_ASSIGNEE_TYPES),
  assigneeId: z.string().cuid("Invalid assignee ID"),
  note: z.string().trim().min(1).max(500).optional(),
});
export type ForwardExpenseDtoType = z.infer<typeof ForwardExpenseDto>;

export const RejectReviewExpenseDto = z.object({
  rejectionReason: z
    .string()
    .trim()
    .min(5, "Rejection reason must be at least 5 characters")
    .max(500),
});
export type RejectReviewExpenseDtoType = z.infer<typeof RejectReviewExpenseDto>;

export const FinalApproveExpenseDto = z.preprocess(
  (v) => v ?? {},
  z
    .object({
      note: z.string().trim().min(1).max(500).optional(),
      /**
       * FULL = approve claimed amount; CUSTOM = approve a lower/equal amount
       * (approvedAmount required when CUSTOM).
       */
      approveMode: z.enum(["FULL", "CUSTOM"]).default("FULL"),
      /** Required when approveMode is CUSTOM; must be > 0 and ≤ claimed amount */
      approvedAmount: amountField.optional(),
      /** ASSIGN = hand payment to a searched admin; SELF = System Admin can pay now (optional admin assignee also allowed) */
      paymentRoute: z.enum(["ASSIGN", "SELF"]),
      assigneeType: z.literal("USER").optional(),
      assigneeId: z.string().cuid("Invalid assignee ID").optional(),
    })
    .superRefine((data, ctx) => {
      if (data.approveMode === "CUSTOM") {
        if (data.approvedAmount == null) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: "Enter the approved amount",
            path: ["approvedAmount"],
          });
        }
      }
      if (data.paymentRoute === "ASSIGN") {
        if (!data.assigneeType || !data.assigneeId) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: "Select a person to send for payment",
            path: ["assigneeId"],
          });
        }
        return;
      }
      // SELF may optionally include assigneeType + assigneeId together
      if (Boolean(data.assigneeType) !== Boolean(data.assigneeId)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "Select a person to assign for payment",
          path: ["assigneeId"],
        });
      }
    }),
);
export type FinalApproveExpenseDtoType = z.infer<typeof FinalApproveExpenseDto>;

export const AssignPaymentExpenseDto = z.object({
  assigneeType: z.literal("USER"),
  assigneeId: z.string().cuid("Invalid assignee ID"),
  note: z.string().trim().min(1).max(500).optional(),
});
export type AssignPaymentExpenseDtoType = z.infer<
  typeof AssignPaymentExpenseDto
>;

export const PaymentCloseExpenseDto = z.object({
  paymentRef: z
    .string()
    .trim()
    .min(2, "Transaction tracking ID is required")
    .max(120),
  paidAt: dateField,
  paidAmount: amountField,
  paymentMethod: z.enum(EXPENSE_PAYMENT_METHODS),
  paymentNote: z.string().trim().min(1).max(500).optional(),
});
export type PaymentCloseExpenseDtoType = z.infer<typeof PaymentCloseExpenseDto>;

export const SendToSaExpenseDto = z.preprocess(
  (v) => v ?? {},
  z.object({
    note: z.string().trim().min(1).max(500).optional(),
  }),
);
export type SendToSaExpenseDtoType = z.infer<typeof SendToSaExpenseDto>;

export const CancelCloseExpenseDto = z.object({
  closeReason: z
    .string()
    .trim()
    .min(5, "Close reason must be at least 5 characters")
    .max(500),
});
export type CancelCloseExpenseDtoType = z.infer<typeof CancelCloseExpenseDto>;
