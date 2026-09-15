import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { buildQuotationSearchFilter } from "../src/modules/quotations/quotation-search.mts";

describe("quotation list search", () => {
  it("returns no filter for blank input", () => {
    assert.equal(buildQuotationSearchFilter("   "), undefined);
  });

  it("searches subject notes, quote metadata, customer, and product fields", () => {
    const filter = buildQuotationSearchFilter("  ACME  ");
    assert.ok(filter);
    assert.equal(filter.length, 5);
    assert.deepEqual(filter[0], {
      quoteNo: { contains: "ACME", mode: "insensitive" },
    });
    assert.deepEqual(filter[2], {
      notes: { contains: "ACME", mode: "insensitive" },
    });

    const customerFilter = filter[3] as { customer: { OR: unknown[] } };
    assert.equal(customerFilter.customer.OR.length, 3);
    const lineItemFilter = filter[4] as {
      lineItems: { some: { OR: unknown[] } };
    };
    assert.equal(lineItemFilter.lineItems.some.OR.length, 4);
  });
});
