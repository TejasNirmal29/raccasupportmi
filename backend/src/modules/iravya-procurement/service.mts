import { createHash, createHmac, randomUUID } from "node:crypto";
import type { Request } from "express";
import { Prisma } from "@prisma/client.ts";
import { prisma } from "@/lib/prisma.mts";
import { AppError } from "@/middlewares/error.middleware.mts";
import { ReceiveRequestDto, SaveOffersDto } from "./validation.mts";
import type { ReceiveRequestDtoType, ReceiveSelectionDtoType, SaveOffersDtoType, SubscriptionSyncDtoType } from "./validation.mts";
import { mapUpstreamOfferUploadError, readResponseBodyWithLimit, trustedAttachmentContentType, validateOfferAttachment } from "./attachment-security.mts";
import { appendStoredOfferAttachment, canAcceptOfferSelection, canUploadCustomerOfferFile, shouldApplySubscriptionSync } from "./subscription-sync-policy.mts";
import { isValidWebhookSignature } from "./signature.mts";

type SignedRequest = Request & { rawBody?: Buffer };

function sharedSecret() {
  const secret = process.env.IRAVYA_PROCUREMENT_SHARED_SECRET?.trim();
  if (!secret || secret.length < 32) throw new AppError("Iravya Procurement shared secret must be at least 32 characters", 503);
  return secret;
}

function verifySignature(req: SignedRequest) {
  const secret = sharedSecret();
  if (!isValidWebhookSignature(req, secret)) throw new AppError("Request signature is invalid or expired", 401);
}

async function recordWebhookDelivery(tx: Prisma.TransactionClient, req: Request) {
  const idempotencyKey = req.get("idempotency-key");
  if (!idempotencyKey) throw new AppError("Webhook idempotency key is missing", 401);
  await tx.$executeRaw`DELETE FROM "iravya_procurement_webhook_events" WHERE "created_at" < NOW() - INTERVAL '10 minutes'`;
  const inserted = await tx.$queryRaw<Array<{ idempotency_key: string }>>`
    INSERT INTO "iravya_procurement_webhook_events" ("idempotency_key")
    VALUES (${idempotencyKey})
    ON CONFLICT ("idempotency_key") DO NOTHING
    RETURNING "idempotency_key"
  `;
  if (inserted.length === 0) throw new AppError("This signed delivery was already processed", 409);
}
function bidmiEndpoint(path: string) {
  const base = process.env.BIDMI_API_BASE_URL?.trim().replace(/\/$/, "");
  if (!base) throw new AppError("Bidmi API base URL is not configured", 503);
  let parsed: URL;
  try { parsed = new URL(base); } catch { throw new AppError("Bidmi API base URL is invalid", 503); }
  if (process.env.NODE_ENV === "production" && parsed.protocol !== "https:") throw new AppError("Bidmi API base URL must use HTTPS in production", 503);
  return `${base}/${path.replace(/^\//, "")}`;
}

async function sendToBidmi(path: string, payload: unknown) {
  const body = JSON.stringify(payload);
  const timestamp = String(Math.floor(Date.now() / 1000));
  const idempotencyKey = randomUUID();
  const target = new URL(bidmiEndpoint(path));
  const signature = createHmac("sha256", sharedSecret()).update(`${timestamp}.${idempotencyKey}.POST.${target.pathname}${target.search}.${body}`).digest("hex");
  const response = await fetch(target, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-iravya-timestamp": timestamp,
      "x-iravya-signature": signature,
      "idempotency-key": idempotencyKey,
    },
    body,
    signal: AbortSignal.timeout(12000),
  });
  if (!response.ok) {
    console.error("[iravya-procurement] Bidmi callback returned an error", { status: response.status });
    throw new AppError(process.env.NODE_ENV === "production" ? "Bidmi callback failed. Please retry or contact your Racca administrator." : `Bidmi callback failed (HTTP ${response.status})`, 502);
  }
}

async function readFromBidmi(path: string) {
  const timestamp = String(Math.floor(Date.now() / 1000));
  const idempotencyKey = randomUUID();
  const target = new URL(bidmiEndpoint(path));
  const signature = createHmac("sha256", sharedSecret()).update(`${timestamp}.${idempotencyKey}.GET.${target.pathname}${target.search}.`).digest("hex");
  const response = await fetch(target, {
    headers: { "x-iravya-timestamp": timestamp, "x-iravya-signature": signature, "idempotency-key": idempotencyKey },
    signal: AbortSignal.timeout(12000),
  });
  if (!response.ok) {
    console.error("[iravya-procurement] Bidmi message request returned an error", { status: response.status });
    throw new AppError(process.env.NODE_ENV === "production" ? "Bidmi request failed. Please retry or contact your Racca administrator." : `Bidmi request failed (HTTP ${response.status})`, 502);
  }
  return response.json() as Promise<{ data?: unknown }>;
}

export const iravyaProcurementService = {
  async receiveRequest(payload: ReceiveRequestDtoType, req: Request) {
    verifySignature(req as SignedRequest);
    const row = await prisma.$transaction(async (tx) => {
      await recordWebhookDelivery(tx, req);
      await tx.$queryRaw<Array<{ id: string }>>`
        SELECT "id" FROM "iravya_procurement_requests" WHERE "bidmi_request_id" = ${payload.requestId} FOR UPDATE
      `;
      const existing = await tx.iravyaProcurementRequest.findUnique({ where: { bidmiRequestId: payload.requestId }, select: { payload: true } });
      const current = existing ? ReceiveRequestDto.safeParse(existing.payload) : null;
      const nextPayload = current?.success && current.data.request.subscriptionVersion > payload.request.subscriptionVersion
        ? {
            ...payload,
            request: {
              ...payload.request,
              subscriptionTier: current.data.request.subscriptionTier,
              subscriptionStatus: current.data.request.subscriptionStatus,
              subscriptionVersion: current.data.request.subscriptionVersion,
              availableOfferTiers: current.data.request.availableOfferTiers,
            },
          }
        : payload;
      return tx.iravyaProcurementRequest.upsert({
        where: { bidmiRequestId: payload.requestId },
        create: {
          bidmiRequestId: payload.requestId,
          requestCode: payload.requestCode,
          customerName: payload.customer.organizationName,
          title: payload.request.title,
          industry: payload.request.industry,
          payload: nextPayload as unknown as Prisma.InputJsonValue,
        },
        // Refresh the signed request snapshot without resetting Racca workflow state.
        update: { payload: nextPayload as unknown as Prisma.InputJsonValue },
        select: { id: true },
      });
    });
    return { requestId: row.id };
  },

  async syncSubscription(payload: SubscriptionSyncDtoType, req: Request) {
    verifySignature(req as SignedRequest);
    return prisma.$transaction(async (tx) => {
      await recordWebhookDelivery(tx, req);
      const ids = payload.updates.map(({ requestId }) => requestId);
      // Lock in a stable order, then read current state. This serializes subscription
      // updates with selection/status transitions and avoids stale read-then-write.
      for (const requestId of [...ids].sort()) {
        await tx.$queryRaw<Array<{ id: string }>>`
          SELECT "id" FROM "iravya_procurement_requests"
          WHERE "bidmi_request_id" = ${requestId}
          FOR UPDATE
        `;
      }
      const rows = await tx.iravyaProcurementRequest.findMany({
        where: { bidmiRequestId: { in: ids } },
        select: { id: true, bidmiRequestId: true, status: true, payload: true },
      });
      const byBidmiId = new Map(rows.map((row) => [row.bidmiRequestId, row]));
      let updated = 0;
      let missing = 0;
      let skipped = 0;
      const missingRequestIds: string[] = [];
      for (const update of payload.updates) {
        const row = byBidmiId.get(update.requestId);
        if (!row) { missing += 1; missingRequestIds.push(update.requestId); continue; }
        if (!["SENT_TO_RIPL", "RESPONSE_RECEIVED"].includes(row.status)) { skipped += 1; continue; }
        const current = ReceiveRequestDto.safeParse(row.payload);
        if (!current.success) throw new AppError("Stored Bidmi request data is invalid; refresh the request before syncing its subscription", 409);
        if (!shouldApplySubscriptionSync(row.status, current.data.request.subscriptionVersion, update.subscriptionVersion)) {
          skipped += 1;
          continue;
        }
        const nextPayload = {
          ...current.data,
          request: {
            ...current.data.request,
            subscriptionTier: update.subscriptionTier,
            subscriptionStatus: update.subscriptionStatus,
            subscriptionVersion: update.subscriptionVersion,
            availableOfferTiers: update.availableOfferTiers,
          },
        };
        const result = await tx.iravyaProcurementRequest.updateMany({
          where: { id: row.id, status: { in: ["SENT_TO_RIPL", "RESPONSE_RECEIVED"] } },
          data: { payload: nextPayload as unknown as Prisma.InputJsonValue },
        });
        if (result.count) updated += 1;
        else skipped += 1;
      }
      return { updated, missing, skipped, missingRequestIds };
    });
  },

  async receiveSelection(riplRequestId: string, payload: ReceiveSelectionDtoType, req: Request) {
    verifySignature(req as SignedRequest);
    await prisma.$transaction(async (tx) => {
      await recordWebhookDelivery(tx, req);
      await tx.$queryRaw<Array<{ id: string }>>`
        SELECT "id" FROM "iravya_procurement_requests" WHERE "id" = ${riplRequestId} FOR UPDATE
      `;
      const row = await tx.iravyaProcurementRequest.findUnique({ where: { id: riplRequestId } });
      if (!row || row.bidmiRequestId !== payload.requestId || row.requestCode !== payload.requestCode) {
        throw new AppError("Iravya request reference does not match", 404);
      }
      const incoming = ReceiveRequestDto.safeParse(row.payload);
      const storedOffers = SaveOffersDto.safeParse({ offers: row.offers });
      const selectedOffer = storedOffers.success
        ? storedOffers.data.offers.find((offer) => offer.tier === payload.selectedTier && offer.visibleToBuyer)
        : undefined;
      if (!incoming.success || !incoming.data.request.availableOfferTiers.includes(payload.selectedTier) || !selectedOffer) {
        throw new AppError("Selected tier is not an eligible customer-visible offer", 409);
      }
      const alreadySelected = row.status === "OFFER_SELECTED" && row.selectedTier === payload.selectedTier;
      if (!canAcceptOfferSelection(row.status, row.selectedTier, payload.selectedTier)) {
        throw new AppError("This request can no longer accept that offer selection", 409);
      }
      if (alreadySelected) return;
      await tx.iravyaProcurementRequest.update({
        where: { id: row.id },
        data: { status: "OFFER_SELECTED", selectedTier: payload.selectedTier, lastCallbackError: null },
      });
    });
    return { received: true };
  },

  async list() {
    return prisma.iravyaProcurementRequest.findMany({ orderBy: { updatedAt: "desc" }, take: 250 });
  },

  async get(id: string) {
    const row = await prisma.iravyaProcurementRequest.findUnique({ where: { id } });
    if (!row) throw new AppError("Iravya Procurement request not found", 404);
    return row;
  },

  async downloadAttachment(id: string, index: number) {
    const request = await this.get(id);
    const payload = request.payload as unknown as ReceiveRequestDtoType;
    const attachment = payload.request.attachments[index];
    if (!attachment) throw new AppError("Request attachment not found", 404);
    const bidmiBase = new URL(bidmiEndpoint(""));
    const downloadUrl = new URL(attachment.downloadUrl);
    if (downloadUrl.origin !== bidmiBase.origin || !downloadUrl.pathname.includes("/bid/iravya-procurement/ripl/")) {
      throw new AppError("Attachment URL is outside the configured Bidmi API", 400);
    }
    const timestamp = String(Math.floor(Date.now() / 1000));
    const idempotencyKey = randomUUID();
    const signature = createHmac("sha256", sharedSecret()).update(`${timestamp}.${idempotencyKey}.GET.${downloadUrl.pathname}${downloadUrl.search}.`).digest("hex");
    const response = await fetch(downloadUrl, {
      headers: { "x-iravya-timestamp": timestamp, "x-iravya-signature": signature, "idempotency-key": idempotencyKey },
      redirect: "manual",
      signal: AbortSignal.timeout(20000),
    });
    if (response.status >= 300 && response.status < 400) throw new AppError("Bidmi attachment redirects are not allowed", 502);
    if (!response.ok) throw new AppError(`Bidmi attachment download failed (HTTP ${response.status})`, 502);
    return {
      body: await readResponseBodyWithLimit(response),
      contentType: trustedAttachmentContentType(attachment.mimeType),
      fileName: attachment.displayName,
    };
  },

  async saveOffers(id: string, dto: SaveOffersDtoType) {
    const request = await this.get(id);
    if (!["SENT_TO_RIPL", "RESPONSE_RECEIVED"].includes(request.status)) {
      throw new AppError("Offers can only be updated before a tier is selected", 409);
    }
    const incoming = ReceiveRequestDto.safeParse(request.payload);
    if (!incoming.success) throw new AppError("Stored Bidmi request data is invalid; refresh the request before saving offers", 409);
    if (incoming.data.request.subscriptionStatus !== "ACTIVE") {
      throw new AppError("The customer subscription is inactive; offers cannot be sent until it is active", 403);
    }
    const availableTiers = new Set(incoming.data.request.availableOfferTiers);
    const unavailableTier = dto.offers.find((offer) => !availableTiers.has(offer.tier));
    if (unavailableTier) {
      throw new AppError(
        `${unavailableTier.tier} is not available for this customer's subscription`,
        400,
      );
    }
    const visibleOffers = dto.offers.filter((offer) => offer.visibleToBuyer);
    if (!visibleOffers.length) {
      throw new AppError(
        "Enable Show to customer and enter a price for at least one tier",
        400,
      );
    }
    const existingOffers = SaveOffersDto.safeParse({ offers: request.offers });
    if (existingOffers.success) {
      const hiddenTierWithSyncedFiles = existingOffers.data.offers.find((existingOffer) => {
        const hadFiles = existingOffer.attachments.length > 0 || existingOffer.attachmentIds.length > 0;
        const nextOffer = dto.offers.find((offer) => offer.tier === existingOffer.tier);
        return existingOffer.visibleToBuyer && hadFiles && !nextOffer?.visibleToBuyer;
      });
      if (hiddenTierWithSyncedFiles) {
        throw new AppError(
          `Remove customer files from ${hiddenTierWithSyncedFiles.tier} and save before hiding the tier`,
          409,
        );
      }
    }
    const publicOffers = visibleOffers.map((offer) => ({
      tier: offer.tier,
      publicName: offer.tier,
      price: offer.price!,
      currency: offer.currency,
      ...(offer.description?.trim() ? { description: offer.description.trim() } : {}),
      validUntil: offer.validUntil,
      attachmentIds: offer.attachments?.map((file) => file.id) ?? offer.attachmentIds,
    }));
    try {
      await sendToBidmi(`bid/iravya-procurement/ripl/${encodeURIComponent(request.bidmiRequestId)}/offers`, { offers: publicOffers });
    } catch (error) {
      await prisma.iravyaProcurementRequest.update({
        where: { id },
        data: { lastCallbackError: error instanceof Error ? error.message.slice(0, 1000) : "Bidmi offer callback failed" },
      });
      throw error;
    }
    // Keep the previously confirmed file list until Bidmi accepts the desired
    // offer state. Otherwise a failed removal sync hides files that still exist
    // upstream and continue counting toward Bidmi's per-tier upload limit.
    return prisma.iravyaProcurementRequest.update({
      where: { id },
      data: {
        offers: dto.offers as unknown as Prisma.InputJsonValue,
        status: publicOffers.length ? "RESPONSE_RECEIVED" : "SENT_TO_RIPL",
        lastCallbackError: null,
      },
    });
  },

  async uploadOfferAttachment(id: string, tier: "L1" | "L2" | "L3", file: Express.Multer.File) {
    const request = await this.get(id);
    if (!["SENT_TO_RIPL", "RESPONSE_RECEIVED"].includes(request.status)) throw new AppError("Files can only be added before a tier is selected", 409);
    if (!file) throw new AppError("Choose a file to upload", 400);
    const incoming = ReceiveRequestDto.safeParse(request.payload);
    if (!incoming.success) {
      throw new AppError("Stored Bidmi request data is invalid; refresh the request before uploading files", 409);
    }
    if (incoming.data.request.subscriptionStatus !== "ACTIVE") {
      throw new AppError("Customer-ready files are available on active paid Iravya Procurement plans only", 403);
    }
    if (!canUploadCustomerOfferFile(
      incoming.data.request.subscriptionTier,
      incoming.data.request.subscriptionStatus,
      incoming.data.request.availableOfferTiers,
      tier,
    )) {
      throw new AppError("This tier is not available for the customer's subscription", 403);
    }
    const safeFile = validateOfferAttachment(file);
    const body = new FormData();
    body.append("file", new Blob([file.buffer], { type: safeFile.mimeType }), safeFile.fileName);
    const uploadPath = `bid/iravya-procurement/ripl/${encodeURIComponent(request.bidmiRequestId)}/offer-attachments?tier=${tier}`;
    const target = new URL(bidmiEndpoint(uploadPath));
    const timestamp = String(Math.floor(Date.now() / 1000));
    const idempotencyKey = randomUUID();
    const digest = createHash("sha256").update(file.buffer).digest("hex");
    const signature = createHmac("sha256", sharedSecret()).update(`${timestamp}.${idempotencyKey}.POST.${target.pathname}${target.search}.${digest}`).digest("hex");
    const response = await fetch(target, {
      method: "POST",
      headers: { "x-iravya-timestamp": timestamp, "x-iravya-signature": signature, "idempotency-key": idempotencyKey },
      body,
      signal: AbortSignal.timeout(30000),
    });
    if (!response.ok) {
      const upstreamPayload: unknown = await response.json().catch(() => null);
      const upstreamError = mapUpstreamOfferUploadError(response.status, upstreamPayload);
      throw new AppError(upstreamError.message, upstreamError.statusCode);
    }
    const result = await response.json() as { data?: { id: string; displayName: string; mimeType: string; fileSizeBytes: number } };
    const uploaded = result.data;
    if (
      !uploaded
      || typeof uploaded.id !== "string"
      || typeof uploaded.displayName !== "string"
      || typeof uploaded.mimeType !== "string"
      || !Number.isSafeInteger(uploaded.fileSizeBytes)
      || uploaded.fileSizeBytes < 0
    ) {
      throw new AppError("Bidmi did not confirm the uploaded file", 502);
    }
    await prisma.$transaction(async (tx) => {
      await tx.$queryRaw<Array<{ id: string }>>`
        SELECT "id" FROM "iravya_procurement_requests" WHERE "id" = ${id} FOR UPDATE
      `;
      const latest = await tx.iravyaProcurementRequest.findUnique({ where: { id }, select: { offers: true } });
      if (!latest) throw new AppError("Iravya Procurement request not found", 404);
      const updatedOffers = appendStoredOfferAttachment(latest.offers, tier, uploaded);
      await tx.iravyaProcurementRequest.update({
        where: { id },
        data: { offers: updatedOffers as unknown as Prisma.InputJsonValue },
      });
    });
    return uploaded;
  },

  async listMessages(id: string) {
    const request = await this.get(id);
    const result = await readFromBidmi(`bid/iravya-procurement/ripl/${encodeURIComponent(request.bidmiRequestId)}/messages`);
    return result.data ?? [];
  },

  async sendMessage(id: string, message: string) {
    const request = await this.get(id);
    await sendToBidmi(`bid/iravya-procurement/ripl/${encodeURIComponent(request.bidmiRequestId)}/messages`, { message });
    return this.listMessages(id);
  },

  async updateStatus(id: string, status: "IN_PROGRESS" | "COMPLETED") {
    const request = await this.get(id);
    const allowed = status === "IN_PROGRESS"
      ? request.status === "OFFER_SELECTED"
      : request.status === "IN_PROGRESS";
    if (!allowed) throw new AppError(`Request must be ${status === "IN_PROGRESS" ? "offer selected" : "in progress"} first`, 409);
    try {
      await sendToBidmi(`bid/iravya-procurement/ripl/${encodeURIComponent(request.bidmiRequestId)}/status`, { status });
    } catch (error) {
      await prisma.iravyaProcurementRequest.update({
        where: { id },
        data: { lastCallbackError: error instanceof Error ? error.message.slice(0, 1000) : "Bidmi status callback failed" },
      });
      throw error;
    }
    return prisma.iravyaProcurementRequest.update({
      where: { id },
      data: { status, lastCallbackError: null },
    });
  },
};
