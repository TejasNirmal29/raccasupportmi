import assert from "node:assert/strict";
import { before, describe, it } from "node:test";

process.env.DATABASE_URL ??=
  "postgresql://test:test@127.0.0.1:5432/racca_test?schema=public";

let isQuotationLinkPermitted: typeof import("../src/modules/customer-pos/service.mts")["isQuotationLinkPermitted"];

before(async () => {
  ({ isQuotationLinkPermitted } = await import(
    "../src/modules/customer-pos/service.mts"
  ));
});

describe("Customer PO quotation access", () => {
  it("requires Quotes view to attach a quotation", () => {
    assert.equal(isQuotationLinkPermitted(null, "quote-1", false), false);
    assert.equal(isQuotationLinkPermitted(null, "quote-1", true), true);
  });

  it("preserves or removes an existing link without Quotes view", () => {
    assert.equal(isQuotationLinkPermitted("quote-1", "quote-1", false), true);
    assert.equal(isQuotationLinkPermitted("quote-1", null, false), true);
  });
});
