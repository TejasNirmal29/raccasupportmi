import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  buildQuotationSnapshot,
  buildQuotationTimeline,
  hasQuotationContentChanges,
  redactQuotationSnapshot,
} from "../src/modules/quotations/version-history.mts";
import { VersionSnapshotParamDto } from "../src/modules/quotations/dto.mts";

function makeQuote(overrides: Record<string, unknown> = {}) {
  return {
    quoteNo: "QUO-0001",
    customerId: "cust-1",
    branchId: "br-1",
    status: "DRAFT" as const,
    issueDate: new Date("2026-12-01"),
    validUntil: new Date("2026-12-15"),
    subtotal: 1000,
    discountTotal: 0,
    cgstAmount: 90,
    sgstAmount: 90,
    igstAmount: 0,
    taxTotal: 180,
    grandTotal: 1180,
    buybackTotal: 200,
    payableAmount: 980,
    placeOfSupply: "Maharashtra",
    isInterState: false,
    gstEnabled: true,
    showSkuHsn: false,
    showUom: true,
    showDiscount: false,
    pricingMode: "PER_LINE",
    combinedProductTotal: null,
    companyGstState: "27",
    companyGstin: "27AAAPL1234C1ZV",
    billingCompanyName: "Acme Corp",
    billingContactName: "Ravi",
    billingPhone: "9999999999",
    billingAddress: "123 Main St",
    billingCity: "Pune",
    billingState: "Maharashtra",
    billingPincode: "411001",
    billingGstNumber: "27BBBPL1234C1ZV",
    shippingSameAsBilling: true,
    shippingCompanyName: null,
    shippingContactName: null,
    shippingPhone: null,
    shippingAddress: null,
    shippingCity: null,
    shippingState: null,
    shippingPincode: null,
    shippingGstNumber: null,
    terms: "Standard terms",
    termsCategory: "GENERAL",
    notes: "Initial note",
    fromName: "Sales Rep",
    fromTitle: "Executive",
    fromPhone: "8888888888",
    fromEmail: "sales@example.com",
    referenceNo: "REF-1",
    currency: "INR",
    salespersonUserId: "user-1",
    revisedFromId: null,
    lineItems: [
      {
        id: "li-1",
        sortOrder: 0,
        lineType: "PRODUCT",
        productId: "prod-1",
        description: "Widget",
        sku: "W-1",
        hsnSac: "8471",
        uom: "NOS",
        quantity: 2,
        unitPrice: 500,
        purchasePrice: 350,
        discountPercent: 0,
        taxableAmount: 1000,
        gstRate: 18,
        cgst: 90,
        sgst: 90,
        igst: 0,
        lineTotal: 1180,
        warrantyMonths: 12,
        warrantyNotes: null,
        internalNote: "Vendor discount 5%",
      },
    ],
    buybacks: [
      {
        id: "bb-1",
        sortOrder: 0,
        productId: null,
        productName: "Old Router",
        sku: "OR-1",
        quantity: 1,
        totalCost: 200,
        remarks: null,
        collectionStatus: "COLLECTED" as const,
      },
    ],
    ...overrides,
  };
}

describe("quotation version history", () => {
  it("builds a full snapshot with header, totals, lineItems, and buybacks", () => {
    const snap = buildQuotationSnapshot(makeQuote());
    assert.equal(snap.header.quoteNo, "QUO-0001");
    assert.equal(snap.totals.grandTotal, 1180);
    assert.equal(snap.totals.buybackTotal, 200);
    assert.equal(snap.totals.payableAmount, 980);
    assert.equal(snap.lineItems.length, 1);
    assert.equal(snap.lineItems[0].purchasePrice, 350);
    assert.equal(snap.lineItems[0].internalNote, "Vendor discount 5%");
    assert.equal(snap.buybacks.length, 1);
    assert.equal(snap.buybacks[0].collectionStatus, "COLLECTED");
  });

  it("ignores status-only changes for content diffing", () => {
    const before = buildQuotationSnapshot(makeQuote({ status: "DRAFT" }));
    const after = buildQuotationSnapshot(makeQuote({ status: "SENT" }));
    assert.equal(hasQuotationContentChanges(before, after), false);
  });

  it("detects actual content changes (notes, line item prices, buybacks)", () => {
    const before = buildQuotationSnapshot(makeQuote());
    const afterNotes = buildQuotationSnapshot(makeQuote({ notes: "Updated note" }));
    assert.equal(hasQuotationContentChanges(before, afterNotes), true);

    const afterLine = buildQuotationSnapshot(
      makeQuote({
        lineItems: [{ ...makeQuote().lineItems[0], id: "li-new", unitPrice: 600 }],
      }),
    );
    assert.equal(hasQuotationContentChanges(before, afterLine), true);
  });

  it("redacts purchasePrice and internalNote without edit permission", () => {
    const snap = buildQuotationSnapshot(makeQuote());
    const redacted = redactQuotationSnapshot(snap, false);
    assert.equal("purchasePrice" in redacted.lineItems[0], false);
    assert.equal("internalNote" in redacted.lineItems[0], false);

    const full = redactQuotationSnapshot(snap, true);
    assert.equal(full.lineItems[0].purchasePrice, 350);
    assert.equal(full.lineItems[0].internalNote, "Vendor discount 5%");
  });

  it("merges versions, status history, and buyback events chronologically", () => {
    const timeline = buildQuotationTimeline({
      versions: [
        {
          id: "v-1",
          versionNumber: 1,
          changeType: "BACKFILL",
          summary: "Rollout baseline",
          changedByName: "System",
          createdAt: "2026-12-29T10:00:00.000Z",
        },
        {
          id: "v-2",
          versionNumber: 2,
          changeType: "UPDATE",
          summary: "Updated pricing",
          changedByName: "Admin",
          createdAt: "2026-12-29T12:00:00.000Z",
        },
      ],
      statusHistory: [
        {
          id: "s-1",
          fromStatus: "DRAFT",
          toStatus: "SENT",
          note: "Sent to customer",
          changedByName: "Admin",
          createdAt: "2026-12-29T11:00:00.000Z",
        },
      ],
      buybackEvents: [
        {
          id: "b-1",
          buybackItemId: "bb-1",
          productName: "Old Router",
          fromStatus: null,
          toStatus: "COLLECTED",
          isBaseline: true,
          actorName: "Tech A",
          createdAt: "2026-12-29T11:30:00.000Z",
        },
      ],
    });

    assert.deepEqual(
      timeline.map((e) => `${e.kind}:${e.id}`),
      ["version:v-2", "buyback:b-1", "status:s-1", "version:v-1"],
    );
  });
});

describe("VersionSnapshotParamDto", () => {
  const validQuoteId = "cm00000000000000000000001";

  it("accepts cuid version IDs and qv_bf_<cuid> backfill IDs", () => {
    assert.equal(
      VersionSnapshotParamDto.safeParse({
        id: validQuoteId,
        versionId: "cm00000000000000000000002",
      }).success,
      true,
    );
    assert.equal(
      VersionSnapshotParamDto.safeParse({
        id: validQuoteId,
        versionId: `qv_bf_${validQuoteId}`,
      }).success,
      true,
    );
  });

  it("rejects empty and overlong version IDs", () => {
    assert.equal(
      VersionSnapshotParamDto.safeParse({ id: validQuoteId, versionId: "" }).success,
      false,
    );
    assert.equal(
      VersionSnapshotParamDto.safeParse({ id: validQuoteId, versionId: "a".repeat(65) }).success,
      false,
    );
  });
});
