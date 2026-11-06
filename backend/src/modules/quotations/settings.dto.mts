import { z } from "zod";

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .nullable()
    .transform((v) => (v === "" ? null : v));

const templateSchema = z.record(z.string(), z.boolean()).optional().nullable();

export const UpdateQuotationSettingsDto = z.object({
  companyName: optionalText(200),
  companyAddress: optionalText(500),
  companyCity: optionalText(100),
  companyState: optionalText(100),
  companyPincode: optionalText(12),
  companyPhone: optionalText(30),
  companyEmail: optionalText(120),
  companyGstin: optionalText(20),
  companyGstState: z
    .union([
      z.string().trim().regex(/^\d{2}$/, "GST state must be a 2-digit code"),
      z.literal(""),
      z.null(),
    ])
    .optional()
    .transform((v) => (v == null || v === "" ? null : v)),
  pan: optionalText(20),
  bankName: optionalText(120),
  bankAccount: optionalText(40),
  ifsc: optionalText(20),
  bankBranch: optionalText(120),
  bankAccountName: optionalText(120),
  swift: optionalText(20),
  defaultTerms: optionalText(8000),
  termsPresets: z
    .record(z.string().regex(/^(?!GENERAL$)[A-Z][A-Z0-9_]{0,39}$/), optionalText(8000))
    .superRefine((presets, ctx) => {
      if (Object.keys(presets).length > 30) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "At most 30 category presets are allowed",
        });
      }
    })
    .optional()
    .nullable(),
  defaultUom: optionalText(20),
  defaultValidityDays: z.coerce.number().int().min(1).max(365).optional(),
  defaultWarranty: optionalText(500),
  defaultDelivery: optionalText(500),
  introText: optionalText(1000),
  closingText: optionalText(500),
  signatoryName: optionalText(120),
  signatoryTitle: optionalText(120),
  bankAccounts: z
    .array(
      z.object({
        bankName: optionalText(120),
        bankAccountName: optionalText(120),
        bankAccount: optionalText(40),
        ifsc: optionalText(20),
        bankBranch: optionalText(120),
        swift: optionalText(20),
      }),
    )
    .max(2)
    .optional()
    .nullable(),
  website: optionalText(200),
  defaultCurrency: optionalText(10),
  defaultGstRate: z.coerce.number().min(0).max(100).optional().nullable(),
  gstEnabled: z.boolean().optional(),
  showSkuHsn: z.boolean().optional(),
  showUom: z.boolean().optional(),
  showDiscount: z.boolean().optional(),
  reverseCharge: z.boolean().optional(),
  salespersonDefaultId: z.string().cuid().optional().nullable(),
  pdfTemplate: templateSchema,
  excelTemplate: templateSchema,
  notificationSettings: z
    .object({
      followUpEnabled: z.boolean().optional(),
      followUpDaysAfterCreate: z.coerce.number().int().min(1).max(365).optional(),
      followUpDaysAfterComplete: z.coerce.number().int().min(1).max(365).optional(),
      validityEndingEnabled: z.boolean().optional(),
      validityEndingDaysBefore: z.coerce
        .number()
        .int()
        .min(1)
        .max(365)
        .optional(),
    })
    .optional()
    .nullable(),
});

export type UpdateQuotationSettingsDtoType = z.infer<
  typeof UpdateQuotationSettingsDto
>;
