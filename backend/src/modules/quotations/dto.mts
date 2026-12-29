import { z } from "zod";
import { QuotationCloseReason, QuotationStatus } from "@prisma/client.ts";
import { buybackItemSchema, UpdateBuybackCollectionDto } from "./buyback.mjs";

export { UpdateBuybackCollectionDto };
import { parseQuotationDate } from "./quotation-date.mts";
import { startOfUtcDay } from "./quotation-validity.mts";

export const QuotationPdfExportQueryDto = z.object({
  documentType: z.enum(["PROFORMA_INVOICE", "QUOTATION"]).optional(),
});
export type QuotationPdfExportQueryDtoType = z.infer<typeof QuotationPdfExportQueryDto>;

const quotationDateField = z
  .union([z.string(), z.date(), z.number()])
  .transform((value, ctx) => {
    try {
      return parseQuotationDate(value);
    } catch {
      ctx.addIssue({
        code: "custom",
        message: "Date must be DD/MM/YYYY",
      });
      return z.NEVER;
    }
  });

const decimalField = (label: string, min = 0) =>
  z.coerce
    .number({ error: `${label} is required` })
    .min(min, `${label} must be >= ${min}`);

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .nullable()
    .transform((v) => (v === "" ? null : v));

const createAddressFields = {
  billingCompanyName: optionalText(200),
  billingContactName: optionalText(120),
  billingPhone: optionalText(30),
  billingAddress: optionalText(500),
  billingCity: optionalText(100),
  billingState: optionalText(100),
  billingPincode: optionalText(12),
  billingGstNumber: optionalText(20),
  shippingSameAsBilling: z.boolean().optional().default(true),
  shippingCompanyName: optionalText(200),
  shippingContactName: optionalText(120),
  shippingPhone: optionalText(30),
  shippingAddress: optionalText(500),
  shippingCity: optionalText(100),
  shippingState: optionalText(100),
  shippingPincode: optionalText(12),
  shippingGstNumber: optionalText(20),
};

/** Update must not default shippingSameAsBilling — omitted means keep existing. */
const updateAddressFields = {
  ...createAddressFields,
  shippingSameAsBilling: z.boolean().optional(),
};

const lineItemSchema = z.object({
  sortOrder: z.coerce.number().int().min(0).optional(),
  lineType: z.enum(["PRODUCT", "CONFIG"]).default("PRODUCT"),
  description: z.string().trim().min(1).max(10000),
  sku: optionalText(50),
  uom: optionalText(20),
  hsnSac: optionalText(50),
  quantity: decimalField("Quantity", 0.01),
  unitPrice: decimalField("Unit price"),
  /** Empty / blank → null (do not coerce "" to 0). */
  purchasePrice: z.preprocess(
    (v) => (v === "" || v === undefined || v === null ? null : v),
    z.coerce
      .number()
      .min(0, "Purchase price must be >= 0")
      .nullable(),
  ),
  discountPercent: decimalField("Discount percent").max(100).default(0),
  gstRate: z.preprocess(
    (value) => (value == null || value === "" ? 18 : value),
    decimalField("GST rate").max(100),
  ),
  warrantyMonths: z.coerce.number().int().min(1).max(120).optional().nullable(),
  warrantyNotes: optionalText(500),
  internalNote: optionalText(2000),
  productId: z.string().cuid("Invalid product ID").optional().nullable(),
});

export const CreateQuotationDto = z.object({
  customerId: z.string().cuid("Invalid customer ID"),
  // Status is forced to DRAFT in the service; clients may omit this field.
  status: z.literal(QuotationStatus.DRAFT).optional().default(QuotationStatus.DRAFT),
  issueDate: quotationDateField,
  validUntil: quotationDateField,
  placeOfSupply: optionalText(100),
  referenceNo: optionalText(80),
  currency: optionalText(10),
  salespersonUserId: z.string().cuid().optional().nullable(),
  gstEnabled: z.boolean().optional(),
  showSkuHsn: z.boolean().optional(),
  showUom: z.boolean().optional(),
  showDiscount: z.boolean().optional(),
  pricingMode: z.enum(["PER_LINE", "TOTAL"]).optional().default("PER_LINE"),
  combinedProductTotal: z.coerce.number().min(0).nullable().optional(),
  terms: optionalText(12000),
  termsCategory: z
    .string()
    .trim()
    .regex(/^(GENERAL|[A-Z][A-Z0-9_]{0,39})$/)
    .optional()
    .nullable(),
  notes: optionalText(2000),
  fromName: optionalText(120),
  fromTitle: optionalText(120),
  fromPhone: optionalText(30),
  fromEmail: optionalText(120),
  ...createAddressFields,
  branchId: z.string().min(1).optional().nullable(),
  // Empty allowed for incomplete DRAFT wizard saves (status forced to DRAFT in service).
  lineItems: z
    .array(lineItemSchema)
    .default([])
    .refine((items) => items.every((item) => item.lineType === "PRODUCT"), {
      message: "Only product line items are allowed",
    }),
  buybacks: z.array(buybackItemSchema).default([]),
}).refine((data) => data.validUntil >= data.issueDate, {
  message: "Valid until must be on or after issue date",
  path: ["validUntil"],
});

export const UpdateQuotationDto = z
  .object({
    /** Last quotation version observed by the client; prevents stale overwrites. */
    expectedUpdatedAt: z.coerce.date().optional(),
    pricingMode: z.enum(["PER_LINE", "TOTAL"]).optional(),
    combinedProductTotal: z.coerce.number().min(0).nullable().optional(),
    customerId: z.string().cuid("Invalid customer ID").optional(),
    status: z.nativeEnum(QuotationStatus).optional(),
    issueDate: quotationDateField.optional(),
    validUntil: quotationDateField.optional(),
    placeOfSupply: optionalText(100),
    referenceNo: optionalText(80),
    currency: optionalText(10),
    salespersonUserId: z.string().cuid().optional().nullable(),
    gstEnabled: z.boolean().optional(),
    showSkuHsn: z.boolean().optional(),
    showUom: z.boolean().optional(),
    showDiscount: z.boolean().optional(),
    terms: optionalText(12000),
    termsCategory: z
      .string()
      .trim()
      .regex(/^(GENERAL|[A-Z][A-Z0-9_]{0,39})$/)
      .optional()
      .nullable(),
    notes: optionalText(2000),
    fromName: optionalText(120),
    fromTitle: optionalText(120),
    fromPhone: optionalText(30),
    fromEmail: optionalText(120),
    ...updateAddressFields,
    branchId: z.string().min(1).optional(),
    // Empty allowed while staying DRAFT; service enforces ≥1 when leaving DRAFT.
    lineItems: z
      .array(lineItemSchema)
      .refine((items) => items.every((item) => item.lineType === "PRODUCT"), {
        message: "Only product line items are allowed",
      })
      .optional(),
    buybacks: z.array(buybackItemSchema).optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "At least one field must be provided",
  })
  .refine(
    (data) => {
      if (data.issueDate == null || data.validUntil == null) return true;
      return data.validUntil >= data.issueDate;
    },
    {
      message: "Valid until must be on or after issue date",
      path: ["validUntil"],
    },
  );

export const QuotationListQueryDto = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(25),
  search: z.string().trim().optional(),
  status: z.nativeEnum(QuotationStatus).optional(),
  customerId: z.string().cuid().optional(),
  createdByUserId: z.string().cuid().optional(),
  dateFrom: quotationDateField.optional(),
  dateTo: quotationDateField.optional(),
  branchId: z.string().trim().optional(),
});

export const QuotationStatsQueryDto = z.object({
  dateFrom: quotationDateField.optional(),
  dateTo: quotationDateField.optional(),
  branchId: z.string().trim().optional(),
});

export const ProductSourcingNotesParamsDto = z.object({
  productId: z.string().cuid("Invalid product ID"),
});

export const ProductSourcingNotesQueryDto = z.object({
  // The migration-seeded Main branch uses the stable non-CUID ID
  // `branch_main_default`; branch access/existence is validated by the service.
  branchId: z.string().trim().min(1, "Invalid branch ID").optional(),
  excludeQuotationId: z.string().cuid("Invalid quotation ID").optional(),
});

export const IdParamDto = z.object({ id: z.string().cuid("Invalid ID") });

export const AttachmentIdParamDto = z.object({
  id: z.string().cuid("Invalid ID"),
  attachmentId: z.string().cuid("Invalid attachment ID"),
});

export const VersionSnapshotParamDto = z.object({
  id: z.string().cuid("Invalid ID"),
  versionId: z.string().min(1).max(64),
});

export const BrandingSlotParamDto = z.object({
  slot: z.enum(["logo", "letterhead", "footer"]),
});

export const BulkStatusDto = z
  .object({
    ids: z.array(z.string().cuid()).min(1).max(100),
    status: z.nativeEnum(QuotationStatus),
    note: optionalText(500),
  })
  .refine((data) => data.status !== QuotationStatus.CLOSED, {
    message: "Use the follow-up workflow to close quotations",
    path: ["status"],
  });

export const BulkDeleteDto = z.object({
  ids: z.array(z.string().cuid()).min(1).max(100),
});

export const CreateCommentDto = z.object({
  body: z.string().trim().min(1).max(5000),
});

export const ApprovalNotesDto = z.object({
  notes: optionalText(2000),
});

export const SendEmailDto = z.object({
  to: z.string().email("Invalid recipient email"),
  subject: optionalText(200),
  message: optionalText(8000),
});

export const RescheduleFollowUpDto = z.object({
  nextFollowUpAt: quotationDateField.refine(
    (d) => startOfUtcDay(d).getTime() >= startOfUtcDay(new Date()).getTime(),
    { message: "Follow-up date cannot be in the past" },
  ),
});

export const CloseQuotationDto = z
  .object({
    closeReason: z.nativeEnum(QuotationCloseReason),
    closeReasonNote: optionalText(500),
  })
  .refine(
    (data) =>
      data.closeReason !== QuotationCloseReason.OTHER ||
      Boolean(data.closeReasonNote?.trim()),
    {
      message: "Please add a note when reason is Other",
      path: ["closeReasonNote"],
    },
  );

export type CreateQuotationDtoType = z.infer<typeof CreateQuotationDto>;
export type UpdateQuotationDtoType = z.infer<typeof UpdateQuotationDto>;
export type QuotationListQueryDtoType = z.infer<typeof QuotationListQueryDto>;
export type QuotationStatsQueryDtoType = z.infer<typeof QuotationStatsQueryDto>;
export type IdParamDtoType = z.infer<typeof IdParamDto>;
export type ProductSourcingNotesParamsDtoType = z.infer<
  typeof ProductSourcingNotesParamsDto
>;
export type ProductSourcingNotesQueryDtoType = z.infer<
  typeof ProductSourcingNotesQueryDto
>;

export const QuotationExcelExportQueryDto = z.object({
  columns: z.string().trim().optional().default(""),
});
export type QuotationExcelExportQueryDtoType = z.infer<
  typeof QuotationExcelExportQueryDto
>;
export type AttachmentIdParamDtoType = z.infer<typeof AttachmentIdParamDto>;
export type BrandingSlotParamDtoType = z.infer<typeof BrandingSlotParamDto>;
export type BulkStatusDtoType = z.infer<typeof BulkStatusDto>;
export type BulkDeleteDtoType = z.infer<typeof BulkDeleteDto>;
export type CreateCommentDtoType = z.infer<typeof CreateCommentDto>;
export type ApprovalNotesDtoType = z.infer<typeof ApprovalNotesDto>;
export type SendEmailDtoType = z.infer<typeof SendEmailDto>;
export type RescheduleFollowUpDtoType = z.infer<typeof RescheduleFollowUpDto>;
export type CloseQuotationDtoType = z.infer<typeof CloseQuotationDto>;
