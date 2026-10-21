import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { resolveQuotationGstRegistration } from "../src/modules/quotations/gst-registration.mts";

describe("quotation GST registration selection", () => {
  it("uses the selected branch GSTIN and its registration state", () => {
    assert.deepEqual(
      resolveQuotationGstRegistration(
        { gstin: "29ABCDE1234F1Z5", state: "Karnataka" },
        { companyGstin: "27AAHCR6518E1ZB", companyGstState: "27" },
      ),
      { companyGstin: "29ABCDE1234F1Z5", companyGstState: "29" },
    );
  });

  it("keeps the global registration for same-state legacy branches", () => {
    assert.deepEqual(
      resolveQuotationGstRegistration(
        { gstin: null, state: "Maharashtra" },
        { companyGstin: "27AAHCR6518E1ZB", companyGstState: "27" },
      ),
      { companyGstin: "27AAHCR6518E1ZB", companyGstState: "27" },
    );
  });

  it("rejects a cross-state branch without its own registration", () => {
    assert.throws(
      () =>
        resolveQuotationGstRegistration(
          { gstin: null, state: "Karnataka" },
          { companyGstin: "27AAHCR6518E1ZB", companyGstState: "27" },
        ),
      /Add the GSTIN for Karnataka branch/,
    );
  });

  it("rejects a branch state that conflicts with the GSTIN state", () => {
    assert.throws(
      () =>
        resolveQuotationGstRegistration(
          { gstin: "29ABCDE1234F1Z5", state: "Maharashtra" },
          { companyGstin: "27AAHCR6518E1ZB", companyGstState: "27" },
        ),
      /does not match the state in its GSTIN/,
    );
  });
});
