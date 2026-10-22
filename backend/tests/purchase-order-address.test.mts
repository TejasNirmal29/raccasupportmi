import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  resolveBranchChangedPurchaseOrderAddress,
  resolvePurchaseOrderAddressFromProfile,
  type PurchaseOrderAddressProfile,
} from "../src/modules/purchase-orders/address.mts";

const profile: PurchaseOrderAddressProfile = {
  sellerCompanyName: "Racca Infotech Pvt. Ltd.",
  sellerAddress: "Branch Street",
  sellerCity: "Pune",
  sellerState: "Maharashtra",
  sellerPincode: "411001",
  sellerGstin: "27AAHCR6518E1ZB",
  branchPhone: "02012345678",
  companyGstState: "27",
};

describe("purchase order billing and shipping address mapping", () => {
  it("persists a distinct shipping company and address when creating a PO", () => {
    const result = resolvePurchaseOrderAddressFromProfile(profile, {
      shippingSameAsBilling: false,
      shippingCompanyName: "Acme Receiving Pvt. Ltd.",
      shippingAddress: "Warehouse 4, Industrial Road",
      shippingCity: "Mumbai",
      shippingState: "Maharashtra",
      shippingPincode: "400001",
    });

    assert.equal(result.shippingSameAsBilling, false);
    assert.equal(result.billingAddress, profile.sellerAddress);
    assert.equal(result.shippingCompanyName, "Acme Receiving Pvt. Ltd.");
    assert.equal(result.shippingAddress, "Warehouse 4, Industrial Road");
    assert.equal(result.shippingCity, "Mumbai");
    assert.equal(result.shippingState, "Maharashtra");
    assert.equal(result.shippingPincode, "400001");
  });

  it("preserves the custom shipping address when the PO branch changes", () => {
    const existing = {
      shippingSameAsBilling: false,
      shippingCompanyName: "Acme Receiving Pvt. Ltd.",
      shippingAddress: "Warehouse 4, Industrial Road",
      shippingCity: "Mumbai",
      shippingState: "Maharashtra",
      shippingPincode: "400001",
    };

    const result = resolveBranchChangedPurchaseOrderAddress(
      {
        ...profile,
        sellerAddress: "New Branch Street",
        sellerCity: "Nashik",
        sellerPincode: "422001",
      },
      {},
      existing,
    );

    assert.equal(result.billingAddress, "New Branch Street");
    assert.equal(result.billingCity, "Nashik");
    assert.equal(result.shippingSameAsBilling, false);
    assert.equal(result.shippingCompanyName, "Acme Receiving Pvt. Ltd.");
    assert.equal(result.shippingAddress, "Warehouse 4, Industrial Road");
    assert.equal(result.shippingCity, "Mumbai");
    assert.equal(result.shippingState, "Maharashtra");
    assert.equal(result.shippingPincode, "400001");
  });
});
