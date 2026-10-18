const syncableStatuses = new Set(["SENT_TO_RIPL", "RESPONSE_RECEIVED"]);
const paidSubscriptionTiers = new Set(["SILVER", "GOLD", "PLATINUM"]);

export function shouldApplySubscriptionSync(
  status: string,
  currentVersion: number,
  incomingVersion: number,
): boolean {
  return syncableStatuses.has(status)
    && Number.isSafeInteger(currentVersion)
    && Number.isSafeInteger(incomingVersion)
    && currentVersion >= 0
    && incomingVersion > currentVersion;
}

export function canAcceptOfferSelection(status: string, selectedTier: string | null, incomingTier: string): boolean {
  if (status === "OFFER_SELECTED") return selectedTier === incomingTier;
  return status === "SENT_TO_RIPL" || status === "RESPONSE_RECEIVED";
}

export function canUploadCustomerOfferFile(
  subscriptionTier: string,
  subscriptionStatus: string,
  availableTiers: readonly string[],
  tier: string,
): boolean {
  return paidSubscriptionTiers.has(subscriptionTier)
    && subscriptionStatus === "ACTIVE"
    && availableTiers.includes(tier);
}

export function appendStoredOfferAttachment(
  currentOffers: unknown,
  tier: string,
  attachment: { id: string; displayName: string; mimeType: string; fileSizeBytes: number },
): Array<Record<string, unknown>> {
  const isRecord = (value: unknown): value is Record<string, unknown> =>
    value !== null && typeof value === "object" && !Array.isArray(value);
  const offers = Array.isArray(currentOffers)
    ? currentOffers.filter(isRecord).map((offer) => ({ ...offer }))
    : [];
  const index = offers.findIndex((offer) => offer.tier === tier);
  const offer = index >= 0 ? offers[index]! : { tier, visibleToBuyer: false };
  const attachments = Array.isArray(offer.attachments)
    ? offer.attachments.filter(isRecord).map((file) => ({ ...file }))
    : [];

  if (!attachments.some((file) => file.id === attachment.id)) attachments.push({ ...attachment });
  const updatedOffer = { ...offer, tier, attachments };
  if (index >= 0) offers[index] = updatedOffer;
  else offers.push(updatedOffer);
  return offers;
}
