import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { appendStoredOfferAttachment, canAcceptOfferSelection, canUploadCustomerOfferFile, shouldApplySubscriptionSync } from "../src/modules/iravya-procurement/subscription-sync-policy.mts";

describe("Racca subscription synchronization concurrency policy", () => {
  it("applies only newer revisions to open requests", () => {
    assert.equal(shouldApplySubscriptionSync("SENT_TO_RIPL", 1, 2), true);
    assert.equal(shouldApplySubscriptionSync("RESPONSE_RECEIVED", 0, 1), true);
    assert.equal(shouldApplySubscriptionSync("SENT_TO_RIPL", 3, 2), false);
    assert.equal(shouldApplySubscriptionSync("SENT_TO_RIPL", 2, 2), false);
    assert.equal(shouldApplySubscriptionSync("OFFER_SELECTED", 1, 2), false);
    assert.equal(shouldApplySubscriptionSync("IN_PROGRESS", 1, 2), false);
    assert.equal(shouldApplySubscriptionSync("COMPLETED", 1, 2), false);
  });

  it("keeps selection idempotent without reopening a terminal request", () => {
    assert.equal(canAcceptOfferSelection("RESPONSE_RECEIVED", null, "L2"), true);
    assert.equal(canAcceptOfferSelection("OFFER_SELECTED", "L2", "L2"), true);
    assert.equal(canAcceptOfferSelection("OFFER_SELECTED", "L1", "L2"), false);
    assert.equal(canAcceptOfferSelection("COMPLETED", "L2", "L2"), false);
  });

  it("keeps the latest version when deliveries arrive out of order", () => {
    let storedVersion = 0;
    for (const version of [4, 2, 3, 1, 5]) {
      if (shouldApplySubscriptionSync("SENT_TO_RIPL", storedVersion, version)) storedVersion = version;
    }
    assert.equal(storedVersion, 5);
  });

  it("allows uploads only for active paid plans and tiers included in the subscription", () => {
    assert.equal(canUploadCustomerOfferFile("SILVER", "ACTIVE", ["L1"], "L1"), true);
    assert.equal(canUploadCustomerOfferFile("GOLD", "ACTIVE", ["L1", "L2"], "L2"), true);
    assert.equal(canUploadCustomerOfferFile("PLATINUM", "ACTIVE", ["L1", "L2", "L3"], "L3"), true);
    assert.equal(canUploadCustomerOfferFile("TRIAL", "ACTIVE", ["L1"], "L1"), false);
    assert.equal(canUploadCustomerOfferFile("GOLD", "SUSPENDED", ["L1", "L2"], "L2"), false);
    assert.equal(canUploadCustomerOfferFile("GOLD", "ACTIVE", ["L1", "L2"], "L3"), false);
  });

  it("keeps uploaded attachment metadata in the Racca draft and appends idempotently", () => {
    const file = { id: "file-1", displayName: "quote.pdf", mimeType: "application/pdf", fileSizeBytes: 1024 };
    const initial = [{ tier: "L1", visibleToBuyer: true, internalNotes: "Private pricing" }];
    const once = appendStoredOfferAttachment(initial, "L1", file);
    const twice = appendStoredOfferAttachment(once, "L1", file);

    assert.equal(twice.length, 1);
    assert.equal(twice[0]?.visibleToBuyer, true);
    assert.equal(twice[0]?.internalNotes, "Private pricing");
    assert.deepEqual(twice[0]?.attachments, [file]);
    assert.deepEqual(initial[0], { tier: "L1", visibleToBuyer: true, internalNotes: "Private pricing" });
  });
});
