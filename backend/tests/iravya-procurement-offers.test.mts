import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { ReceiveRequestDto, SaveOffersDto, SubscriptionSyncDto } from "../src/modules/iravya-procurement/validation.mts";

const visibleOffer = {
  tier: "L1" as const,
  visibleToBuyer: true,
  publicName: "Essential support",
  price: 12500,
  currency: "INR",
  description: "Remote support, monthly maintenance, and monthly service reviews.",
};

describe("Iravya procurement subscription sync contract", () => {
  it("accepts a Trial-to-paid update for an open Bidmi request", () => {
    const result = SubscriptionSyncDto.parse({ updates: [{ requestId: "01a140af-9e37-748e-83ac-660415c3ff76", subscriptionVersion: 2, subscriptionTier: "GOLD", subscriptionStatus: "ACTIVE", availableOfferTiers: ["L1", "L2"] }] });
    assert.equal(result.updates[0]?.subscriptionTier, "GOLD");
    assert.deepEqual(result.updates[0]?.availableOfferTiers, ["L1", "L2"]);
  });

  it("rejects duplicate request IDs and batches over 100", () => {
    const update = { requestId: "01a140af-9e37-748e-83ac-660415c3ff76", subscriptionVersion: 1, subscriptionTier: "TRIAL", subscriptionStatus: "ACTIVE", availableOfferTiers: ["L1"] };
    assert.equal(SubscriptionSyncDto.safeParse({ updates: [update, update] }).success, false);
    assert.equal(SubscriptionSyncDto.safeParse({ updates: Array.from({ length: 101 }, (_, index) => ({ ...update, requestId: "01a140af-9e37-748e-83ac-660415c3ff" + index.toString(16).padStart(2, "0") })) }).success, false);
  });
});

describe("Iravya procurement offer contract", () => {
  it("defaults legacy empty tier snapshots to the Trial L1 offer", () => {
    const result = ReceiveRequestDto.parse({
      schemaVersion: 1,
      source: "BIDMI",
      requestId: "01a140af-9e37-748e-83ac-660415c3ff76",
      requestCode: "IRV-2026-0001",
      customer: { organizationName: "Customer" },
      requester: {},
      request: {
        title: "Trial request",
        industry: "Real Estate",
        deliveryLocation: "Main office",
        urgency: "STANDARD",
        availableOfferTiers: [],
        items: [{ category: "Office", item: "Chair", quantity: 1, unit: "Nos" }],
      },
    });

    assert.deepEqual(result.request.availableOfferTiers, ["L1"]);
    assert.equal(result.request.subscriptionTier, "TRIAL");
    assert.equal(result.request.subscriptionStatus, "ACTIVE");
  });

  it("accepts a paid subscription tier from Bidmi", () => {
    const result = ReceiveRequestDto.parse({
      schemaVersion: 1, source: "BIDMI", requestId: "01a140af-9e37-748e-83ac-660415c3ff76",
      requestCode: "IRV-2026-0002", customer: { organizationName: "Customer" }, requester: {},
      request: { title: "Paid request", industry: "Real Estate", subscriptionTier: "SILVER", deliveryLocation: "Main office", urgency: "STANDARD", items: [{ category: "Office", item: "Chair", quantity: 1, unit: "Nos" }] },
    });
    assert.equal(result.request.subscriptionTier, "SILVER");
  });

  it("accepts a complete customer-visible offer without changing Bidmi field names", () => {
    const result = SaveOffersDto.parse({ offers: [visibleOffer] });

    assert.equal(result.offers[0]?.publicName, visibleOffer.publicName);
    assert.equal(result.offers[0]?.visibleToBuyer, true);
    assert.equal(result.offers[0]?.description, visibleOffer.description);
  });

  it("keeps an incomplete hidden tier as a private Racca draft beside a visible tier", () => {
    const result = SaveOffersDto.parse({
      offers: [visibleOffer, { tier: "L2", visibleToBuyer: false, internalNotes: "Pricing draft" }],
    });

    assert.equal(result.offers[1]?.visibleToBuyer, false);
    assert.equal(result.offers[1]?.internalNotes, "Pricing draft");
  });

  it("rejects hidden-only submissions with clear customer visibility guidance", () => {
    const result = SaveOffersDto.safeParse({
      offers: [{ tier: "L1", visibleToBuyer: false, internalNotes: "Private draft" }],
    });

    assert.equal(result.success, false);
    assert.match(
      result.error?.issues.map((issue) => issue.message).join(" ") ?? "",
      /Enable Show to customer/,
    );
  });

  it("requires a price for customer-visible tiers", () => {
    const result = SaveOffersDto.safeParse({ offers: [{ tier: "L1", visibleToBuyer: true }] });

    assert.equal(result.success, false);
    const messages = result.error?.issues.map((issue) => issue.message).join(" ") ?? "";
    assert.match(messages, /offer price/);
    assert.doesNotMatch(messages, /offer name|description/);
  });

  it("accepts a customer-visible offer without an offer name or description", () => {
    const result = SaveOffersDto.safeParse({
      offers: [{ tier: "L2", visibleToBuyer: true, price: 12500 }],
    });

    assert.equal(result.success, true);
    if (!result.success) throw result.error;
    assert.equal(result.data.offers[0]?.publicName, undefined);
    assert.equal(result.data.offers[0]?.description, undefined);
  });

  it("keeps visibility private when an older client omits the visibility flag", () => {
    const result = SaveOffersDto.safeParse({
      offers: [{ ...visibleOffer, visibleToBuyer: undefined }],
    });

    assert.equal(result.success, false);
    assert.match(
      result.error?.issues.map((issue) => issue.message).join(" ") ?? "",
      /Enable Show to customer/,
    );
  });
});
