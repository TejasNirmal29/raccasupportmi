import assert from "node:assert/strict";
import { before, describe, it } from "node:test";

process.env.DATABASE_URL ??=
  "postgresql://test:test@127.0.0.1:5432/racca_test?schema=public";

let isQuotationLinkPermitted: typeof import("../src/modules/customer-pos/service.mts")["isQuotationLinkPermitted"];
let validateQuotationLinkAccess: typeof import("../src/modules/customer-pos/service.mts")["validateQuotationLinkAccess"];
let mapCustomerPoToDcPrefill: typeof import("../src/modules/customer-pos/service.mts")["mapCustomerPoToDcPrefill"];

before(async () => {
  ({
    isQuotationLinkPermitted,
    validateQuotationLinkAccess,
    mapCustomerPoToDcPrefill,
  } = await import("../src/modules/customer-pos/service.mts"));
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

  it("allows linking a quote in branch B to a PO in branch A when actor can access branch B and customer matches", () => {
    assert.doesNotThrow(() =>
      validateQuotationLinkAccess(
        {
          id: "quote-1",
          customerId: "cust-1",
          branchId: "branch-b",
          createdByTechId: null,
        },
        "cust-1",
        { id: "admin-1", role: "SUPER_ADMIN" },
        true,
      ),
    );
  });

  it("denies linking a quote from an inaccessible branch", () => {
    assert.throws(
      () =>
        validateQuotationLinkAccess(
          {
            id: "quote-1",
            customerId: "cust-1",
            branchId: "branch-b",
            createdByTechId: null,
          },
          "cust-1",
          { id: "admin-1", role: "SUPER_ADMIN" },
          false,
        ),
      /branch/i,
    );
  });

  it("denies linking a quote belonging to a different customer", () => {
    assert.throws(
      () =>
        validateQuotationLinkAccess(
          {
            id: "quote-1",
            customerId: "cust-2",
            branchId: "branch-b",
            createdByTechId: null,
          },
          "cust-1",
          { id: "admin-1", role: "SUPER_ADMIN" },
          true,
        ),
      /customer/i,
    );
  });

  it("preserves technician ownership scope when linking a quotation", () => {
    assert.throws(
      () =>
        validateQuotationLinkAccess(
          {
            id: "quote-1",
            customerId: "cust-1",
            branchId: "branch-b",
            createdByTechId: "tech-2",
          },
          "cust-1",
          { id: "tech-1", role: "TECHNICIAN" },
          true,
        ),
      /permission/i,
    );

    assert.doesNotThrow(() =>
      validateQuotationLinkAccess(
        {
          id: "quote-1",
          customerId: "cust-1",
          branchId: "branch-b",
          createdByTechId: "tech-1",
        },
        "cust-1",
        { id: "tech-1", role: "TECHNICIAN" },
        true,
      ),
    );
  });
});

describe("Customer PO DC prefill mapping", () => {
  it("filters service lines, serializes quantity as number, and excludes pricing/internal notes", () => {
    const prefill = mapCustomerPoToDcPrefill({
      id: "po-1",
      poNumber: "PO-001",
      receivedDate: new Date("2026-01-15T00:00:00.000Z"),
      branchId: "branch-a",
      customerId: "cust-1",
      quotationId: "quote-1",
      customer: {
        companyName: "Acme Corp",
        address: "123 Main St",
        city: "Mumbai",
        pocName: "Alice",
        pocPhone: "8888888888",
        gstNumber: "27ABCDE1234F1Z5",
      },
      quotation: {
        id: "quote-1",
        quoteNo: "Q-001",
        isDeleted: false,
      },
      lines: [
        {
          id: "pol-1",
          productId: "prod-1",
          description: "Router X",
          sku: "RTR-X",
          hsnSac: "8517",
          uom: "Nos",
          orderedQty: "3",
          dispatchedQty: 0,
          product: { name: "Router X", sku: "RTR-X", requireSerialNumbers: true },
        },
      ],
    });

    assert.equal(prefill.poNumber, "PO-001");
    assert.equal(prefill.quoteNo, "Q-001");
    assert.equal(prefill.address, "123 Main St");
    assert.equal(prefill.city, "Mumbai");
    assert.equal(prefill.pocName, "Alice");
    assert.equal(prefill.pocPhone, "8888888888");
    assert.equal(prefill.gstNumber, "27ABCDE1234F1Z5");
    assert.equal("deliveryAddress" in prefill, false);
    assert.equal("contactEmail" in prefill, false);
    assert.equal("pocEmail" in prefill, false);
    assert.equal(prefill.hasLinkedProducts, true);
    assert.equal(prefill.lines.length, 1);
    assert.equal(prefill.lines[0].productId, "prod-1");
    assert.equal(prefill.lines[0].quantity, 3);
    assert.equal(typeof prefill.lines[0].quantity, "number");
    assert.equal("unitPrice" in prefill.lines[0], false);
    assert.equal("notes" in prefill, false);
  });

  it("allows customer and PO prefill when there is no linked active quote", () => {
    const prefill = mapCustomerPoToDcPrefill({
      id: "po-2",
      poNumber: "PO-002",
      receivedDate: new Date("2026-01-16T00:00:00.000Z"),
      branchId: "branch-a",
      customerId: "cust-1",
      quotationId: null,
      customer: {
        companyName: "Acme Corp",
        address: null,
        city: null,
        pocName: null,
        pocPhone: null,
        gstNumber: null,
      },
      quotation: null,
    });

    assert.equal(prefill.poNumber, "PO-002");
    assert.equal(prefill.companyName, "Acme Corp");
    assert.equal(prefill.hasLinkedProducts, false);
    assert.deepEqual(prefill.lines, []);
  });
});
