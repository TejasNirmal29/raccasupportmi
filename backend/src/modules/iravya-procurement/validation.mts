import { z } from "zod";

const incomingRequest = z.object({
  schemaVersion: z.literal(1),
  source: z.literal("BIDMI"),
  requestId: z.uuid(),
  requestCode: z.string().min(1).max(100),
  customer: z.object({ organizationName: z.string().min(1).max(300) }),
  requester: z.object({ name: z.string().max(200).nullable().optional(), email: z.string().max(320).nullable().optional(), phone: z.string().max(50).nullable().optional() }).passthrough(),
  request: z.object({
    title: z.string().min(1).max(200),
    industry: z.string().min(1).max(100),
    subscriptionTier: z.enum(["TRIAL", "SILVER", "GOLD", "PLATINUM"]).default("TRIAL"),
    subscriptionStatus: z.enum(["ACTIVE", "SUSPENDED", "EXPIRED"]).default("ACTIVE"),
    subscriptionVersion: z.number().int().nonnegative().default(0),
    description: z.string().max(10000).nullable().optional(),
    deliveryLocation: z.string().min(1).max(1500),
    requiredBy: z.string().datetime().nullable().optional(),
    urgency: z.enum(["STANDARD", "URGENT"]),
    availableOfferTiers: z.array(z.enum(["L1", "L2", "L3"])).max(3).default(["L1"]).transform((tiers) => tiers.length ? tiers : ["L1"]),
    items: z.array(z.object({
      category: z.string().min(1).max(150),
      item: z.string().min(1).max(200),
      quantity: z.number().positive(),
      unit: z.string().min(1).max(30),
      specification: z.string().max(10000).nullable().optional(),
    })).min(1).max(100),
    attachments: z.array(z.object({
      displayName: z.string().min(1).max(200),
      downloadUrl: z.string().url(),
      mimeType: z.string().max(100).nullable().optional(),
      fileSizeBytes: z.number().int().positive().nullable().optional(),
    })).max(10).default([]),
    approvedAt: z.string().datetime().nullable().optional(),
  }),
});

export const ReceiveRequestDto = incomingRequest;
export type ReceiveRequestDtoType = z.infer<typeof incomingRequest>;

export const SubscriptionSyncDto = z.object({
  updates: z.array(z.object({
    requestId: z.uuid(),
    subscriptionVersion: z.number().int().positive(),
    subscriptionTier: z.enum(["TRIAL", "SILVER", "GOLD", "PLATINUM"]),
    subscriptionStatus: z.enum(["ACTIVE", "SUSPENDED", "EXPIRED"]),
    availableOfferTiers: z.array(z.enum(["L1", "L2", "L3"])).min(1).max(3),
  })).min(1).max(100).refine((updates) => new Set(updates.map(({ requestId }) => requestId)).size === updates.length, "Each request can only be updated once"),
});
export type SubscriptionSyncDtoType = z.infer<typeof SubscriptionSyncDto>;

export const ReceiveSelectionDto = z.object({
  requestId: z.uuid(),
  requestCode: z.string().min(1).max(100),
  selectedTier: z.enum(["L1", "L2", "L3"]),
  selectedAt: z.string().datetime(),
});
export type ReceiveSelectionDtoType = z.infer<typeof ReceiveSelectionDto>;

export const OfferDto = z.object({
  tier: z.enum(["L1", "L2", "L3"]),
  publicName: z.string().trim().max(100).optional(),
  visibleToBuyer: z.boolean().default(false),
  internalNotes: z.string().max(5000).optional(),
  price: z.number().nonnegative().optional(),
  currency: z.string().length(3).default("INR"),
  description: z.string().trim().max(10000).optional(),
  validUntil: z.string().datetime().optional(),
  proposalUrl: z.string().max(1000).optional(),
  attachments: z.array(z.object({ id: z.uuid(), displayName: z.string().min(1).max(200) })).max(5).default([]),
  attachmentIds: z.array(z.uuid()).max(5).default([]),
}).superRefine((offer, ctx) => {
  if (!offer.visibleToBuyer) return;
  if (offer.price === undefined) {
    ctx.addIssue({ code: "custom", path: ["price"], message: "Enter the offer price" });
  }
});

export const SaveOffersDto = z.object({ offers: z.array(OfferDto).min(1, "Select at least one customer offer").max(3) })
  .refine(({ offers }) => new Set(offers.map(({ tier }) => tier)).size === offers.length, "Each service tier can only be entered once")
  .refine(({ offers }) => offers.some(({ visibleToBuyer }) => visibleToBuyer), {
    path: ["offers"],
    message: "Enable Show to customer and enter a price for at least one tier",
  });
export type SaveOffersDtoType = z.infer<typeof SaveOffersDto>;

export const UpdateStatusDto = z.object({ status: z.enum(["IN_PROGRESS", "COMPLETED"]) });
export const ProcurementMessageDto = z.object({ message: z.string().trim().min(1).max(4000) });
export const OfferUploadDto = z.object({ id: z.string().cuid() });
export const OfferUploadQueryDto = z.object({ tier: z.enum(["L1", "L2", "L3"]) });
