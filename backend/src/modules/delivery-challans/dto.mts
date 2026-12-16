import { z } from "zod";

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .nullable()
    .transform((v) => (v === "" ? null : v));

const decimalField = (label: string, min = 0) =>
  z.coerce.number({ error: `${label} is required` }).min(min);

const REMARKS = [
  "REGULAR_SALES",
  "DEMO",
  "RETURN",
  "REPLACEMENT",
  "STOCK_TRANSFER",
  "OTHERS",
] as const;

const lineSerialSchema = z
  .object({
    inventorySerialId: z.string().cuid("Invalid serial ID").optional().nullable(),
    serialNumber: z.string().trim().min(1).max(100),
  })
  .refine((s) => Boolean(s.serialNumber.trim()), {
    message: "Serial number is required",
  });

const customerPoLineIdSchema = z
  .string()
  .trim()
  .min(1, "Invalid Customer PO line ID")
  .max(64, "Invalid Customer PO line ID")
  .refine(
    (val) =>
      /^cpol_[0-9a-f]{32}$/.test(val) ||
      z.string().cuid().safeParse(val).success,
    "Invalid Customer PO line ID",
  );

const lineItemSchema = z
  .object({
    sortOrder: z.coerce.number().int().min(0).optional(),
    description: z.string().trim().min(1).max(20000),
    sku: optionalText(50),
    uom: optionalText(20),
    hsnSac: optionalText(50),
    quantity: decimalField("Quantity", 0.01),
    unitPrice: z.coerce.number().min(0).optional().nullable(),
    productId: z.string().cuid("Invalid product ID").optional().nullable(),
    customerPoLineId: customerPoLineIdSchema.optional().nullable(),
    remark: z.enum(REMARKS).default("REGULAR_SALES"),
    remarkOther: optionalText(200),
    serials: z.array(lineSerialSchema).optional().default([]),
  })
  .superRefine((line, ctx) => {
    if (line.remark === "OTHERS" && !line.remarkOther?.trim()) {
      ctx.addIssue({
        code: "custom",
        path: ["remarkOther"],
        message: "Enter a remark when Others is selected",
      });
    }
    if (!line.description?.trim()) {
      ctx.addIssue({
        code: "custom",
        path: ["description"],
        message: "Item name is required",
      });
    }
    const serials = line.serials ?? [];
    const qty = Number(line.quantity);
    if (serials.length > 0 && Number.isFinite(qty)) {
      if (Math.abs(serials.length - qty) > 0.001) {
        ctx.addIssue({
          code: "custom",
          path: ["serials"],
          message: `Serial count (${serials.length}) must match quantity (${qty})`,
        });
      }
    }
    const nums = serials.map((s) => s.serialNumber.trim().toLowerCase());
    if (new Set(nums).size !== nums.length) {
      ctx.addIssue({
        code: "custom",
        path: ["serials"],
        message: "Duplicate serial numbers on the same line are not allowed",
      });
    }
  });

const shippingFields = {
  shippingCompanyName: optionalText(200),
  shippingContactName: optionalText(120),
  shippingPhone: optionalText(30),
  shippingAddress: optionalText(2000),
  shippingCity: optionalText(100),
  shippingState: optionalText(100),
  shippingPincode: optionalText(12),
  shippingGstNumber: optionalText(20),
};

function validateUniqueSerialsAcrossLines(
  lineItems: Array<{ serials?: Array<{ serialNumber: string }> }>,
  ctx: z.RefinementCtx,
): void {
  const seen = new Map<string, number>();
  lineItems.forEach((line, lineIndex) => {
    for (const serial of line.serials ?? []) {
      const normalized = serial.serialNumber.trim().toLowerCase();
      if (!normalized) continue;
      if (seen.has(normalized)) {
        ctx.addIssue({
          code: "custom",
          path: ["lineItems", lineIndex, "serials"],
          message: `Duplicate serial number "${serial.serialNumber.trim()}" across delivery challan lines`,
        });
      } else {
        seen.set(normalized, lineIndex);
      }
    }
  });
}

export const CreateDeliveryChallanDto = z
  .object({
    dcNo: z.string().trim().max(40).optional(),
    customerId: z.string().cuid("Invalid customer ID"),
    branchId: z.string().min(1).optional(),
    challanDate: z.coerce.date(),
    customerPoId: z.string().cuid("Invalid Customer PO ID").optional().nullable(),
    customerPoNumber: optionalText(80),
    customerPoDate: z.coerce.date().optional().nullable(),
    transportMode: optionalText(120),
    addWarranty: z.boolean().optional().default(false),
    totalAmount: z.coerce.number().min(0).optional().nullable(),
    notes: optionalText(2000),
    signatoryMode: z.enum(["EMPTY", "IMAGE"]).optional().default("EMPTY"),
    signatoryName: optionalText(120),
    ...shippingFields,
    lineItems: z.array(lineItemSchema).min(1),
  })
  .superRefine((data, ctx) => {
    validateUniqueSerialsAcrossLines(data.lineItems, ctx);
  });
export type CreateDeliveryChallanDtoType = z.infer<
  typeof CreateDeliveryChallanDto
>;

export const UpdateDeliveryChallanDto = z
  .object({
    dcNo: z.string().trim().min(1).max(40).optional(),
    customerId: z.string().cuid("Invalid customer ID").optional(),
    branchId: z.string().min(1).optional(),
    challanDate: z.coerce.date().optional(),
    customerPoId: z.string().cuid("Invalid Customer PO ID").optional().nullable(),
    customerPoNumber: optionalText(80),
    customerPoDate: z.coerce.date().optional().nullable(),
    transportMode: optionalText(120),
    addWarranty: z.boolean().optional(),
    totalAmount: z.coerce.number().min(0).optional().nullable(),
    notes: optionalText(2000),
    signatoryMode: z.enum(["EMPTY", "IMAGE"]).optional(),
    signatoryName: optionalText(120),
    ...shippingFields,
    lineItems: z.array(lineItemSchema).min(1).optional(),
  })
  .refine((d) => Object.keys(d).length > 0, {
    message: "At least one field must be provided",
  })
  .superRefine((data, ctx) => {
    if (data.lineItems) {
      validateUniqueSerialsAcrossLines(data.lineItems, ctx);
    }
  });
export type UpdateDeliveryChallanDtoType = z.infer<
  typeof UpdateDeliveryChallanDto
>;

export const DeliveryChallanListQueryDto = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(25),
  search: z.string().trim().optional(),
  status: z.enum(["DRAFT", "DISPATCHED", "CLOSED", "CANCELLED"]).optional(),
  customerId: z.string().cuid("Invalid customer ID").optional(),
  branchId: z.string().min(1).optional(),
  podReminder: z.enum(["true", "false"]).transform((value) => value === "true").optional(),
});
export type DeliveryChallanListQueryDtoType = z.infer<
  typeof DeliveryChallanListQueryDto
>;

export const DISPATCH_COURIERS = [
  "SELF",
  "BLUEDART", "MARK_EXPRESS", "SHREE_MARUTI", "ANJALI_COURIERS",
  "TIRUPATHI", "KALAYATAN_CARGO", "DTDC", "INDIA_POST", "DHL_EXPRESS",
  "FEDEX", "UPS", "DELHIVERY", "GATI", "SAFEXPRESS", "TCI_EXPRESS",
  "PROFESSIONAL_COURIERS", "TRACKON", "XPRESSBEES", "EKART", "SHADOWFAX",
  "VRL_LOGISTICS", "ALLCARGO", "OTHERS",
] as const;
export const DispatchDeliveryChallanDto = z.object({
  dispatchDate: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/).refine((value) => {
    const parsed = new Date(`${value}T00:00:00.000Z`);
    return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
  }, "Enter a valid dispatch date"),
  courierCompany: z.enum(DISPATCH_COURIERS).optional(),
  courierOtherName: optionalText(160),
  selfPersonName: optionalText(120),
  docketNumber: z.string().trim().max(120).optional(),
  trackingLink: z.preprocess(
    (value) => (typeof value === "string" && value.trim() === "" ? null : value),
    z.string().trim().max(500).url("Enter a valid tracking URL").refine(
      (value) => {
        try {
          return new URL(value).protocol === "https:";
        } catch {
          return false;
        }
      },
      "Tracking URL must use HTTPS",
    ).nullable().optional(),
  ),
}).superRefine((v, ctx) => {
  if (!v.courierCompany) {
    return;
  }
  if (v.courierCompany === "SELF") {
    if (!v.selfPersonName) {
      ctx.addIssue({ code: "custom", path: ["selfPersonName"], message: "Enter the person carrying the delivery" });
    }
    return;
  }
  if (!v.docketNumber) {
    ctx.addIssue({ code: "custom", path: ["docketNumber"], message: "Enter the docket number" });
  }
  if (v.courierCompany === "OTHERS" && !v.courierOtherName) {
    ctx.addIssue({ code: "custom", path: ["courierOtherName"], message: "Enter the courier company name" });
  }
});
export type DispatchDeliveryChallanDtoType = z.infer<typeof DispatchDeliveryChallanDto>;

export const NextDcNoQueryDto = z.object({
  branchId: z.string().min(1).optional(),
});
export type NextDcNoQueryDtoType = z.infer<typeof NextDcNoQueryDto>;

export const IdParamDto = z.object({ id: z.string().cuid("Invalid ID") });
export type IdParamDtoType = z.infer<typeof IdParamDto>;

export const PodDocumentParamDto = z.object({
  id: z.string().cuid("Invalid ID"),
  docId: z.string().cuid("Invalid document ID"),
});
export type PodDocumentParamDtoType = z.infer<typeof PodDocumentParamDto>;

export const DEFAULT_DC_ACKNOWLEDGMENT =
  "Received the above mentioned goods in good order & condition.";

export const UpdateDeliveryChallanSettingsDto = z.object({
  defaultRemark: z.enum(REMARKS).optional(),
  defaultAddWarranty: z.boolean().optional(),
  defaultUom: optionalText(20),
  defaultTransportMode: optionalText(120),
  acknowledgmentText: optionalText(500),
  defaultSignatoryName: optionalText(120),
});
export type UpdateDeliveryChallanSettingsDtoType = z.infer<
  typeof UpdateDeliveryChallanSettingsDto
>;
