import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { applyQuotationBranchAddress } from "../src/modules/quotations/branch-pdf-address.mts";
import { resolveQuotationSellerContact } from "../src/modules/quotations/seller-contact.mts";

describe("quotation PDF branch address", () => {
  it("uses the selected quotation branch address instead of global company address", () => {
    const settings = {
      address: "Head office address",
      city: "Head office city",
      pincode: "111111",
      addressState: "Head office state",
    };

    assert.deepEqual(
      applyQuotationBranchAddress(settings, {
        address: "Branch street address",
        city: "Mumbai",
        state: "Maharashtra",
        pincode: "400001",
      }),
      {
        address: "Branch street address",
        city: "Mumbai",
        pincode: "400001",
        addressState: "Maharashtra",
      },
    );
  });

  it("does not copy a global postal code when the branch has no postal code", () => {
    const settings = { address: "Head office", pincode: "111111" };

    assert.deepEqual(
      applyQuotationBranchAddress(settings, {
        address: "Branch office",
        city: "Mumbai",
        pincode: null,
        state: null,
      }),
      {
        address: "Branch office",
        city: "Mumbai",
        pincode: "",
        addressState: "",
      },
    );
  });

  it("preserves company settings when quotation has no related branch", () => {
    const settings = { address: "Company address", pincode: "111111" };
    assert.equal(applyQuotationBranchAddress(settings, null), settings);
  });

  it("uses the quotation sign-off contact instead of global company contact", () => {
    const contact = resolveQuotationSellerContact(
      { email: "company@example.com", phone: "9000000000" },
      { email: "admin@example.com", phone: "9373900080" },
    );

    assert.deepEqual(contact, {
      email: "admin@example.com",
      phone: "9373900080",
    });
  });

  it("falls back to company contact for older quotations without sign-off values", () => {
    assert.deepEqual(
      resolveQuotationSellerContact({ email: "company@example.com", phone: "9000000000" }),
      { email: "company@example.com", phone: "9000000000" },
    );
  });

});
