import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { shouldRefreshPurchaseOrderSellerSnapshot } from "../src/modules/purchase-orders/snapshot-policy.mts";

describe("purchase order seller snapshot refresh policy", () => {
  const unchanged = {
    branchChanged: false,
    registrationChanged: false,
    gstEnabled: false,
  };

  it("snapshots a newly available GSTIN when GST is enabled", () => {
    assert.equal(
      shouldRefreshPurchaseOrderSellerSnapshot(
        { sellerCompanyName: "Racca Infotech", sellerGstin: null },
        { ...unchanged, gstEnabled: true },
      ),
      true,
    );
  });

  it("does not refresh an intentionally GST-free seller snapshot", () => {
    assert.equal(
      shouldRefreshPurchaseOrderSellerSnapshot(
        { sellerCompanyName: "Racca Infotech", sellerGstin: null },
        unchanged,
      ),
      false,
    );
  });

  it("preserves a complete snapshot unless its branch or registration changes", () => {
    const snapshot = {
      sellerCompanyName: "Racca Infotech",
      sellerGstin: "27ABCDE1234F1Z5",
    };

    assert.equal(
      shouldRefreshPurchaseOrderSellerSnapshot(snapshot, unchanged),
      false,
    );
    assert.equal(
      shouldRefreshPurchaseOrderSellerSnapshot(snapshot, {
        ...unchanged,
        branchChanged: true,
      }),
      true,
    );
    assert.equal(
      shouldRefreshPurchaseOrderSellerSnapshot(snapshot, {
        ...unchanged,
        registrationChanged: true,
      }),
      true,
    );
  });
});
