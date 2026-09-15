import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  generatePublicSlug,
  PUBLIC_SLUG_REGEX,
  PUBLIC_SLUG_LENGTH,
  buildPublicStatusPayload,
} from "../src/modules/customer/public-slug.mts";
import type { PublicCustomerStatusRow } from "../src/modules/customer/interface.mts";

describe("generatePublicSlug", () => {
  it("generates 12-char base64url tokens with no padding", () => {
    for (let i = 0; i < 100; i++) {
      const slug = generatePublicSlug();
      assert.equal(slug.length, PUBLIC_SLUG_LENGTH);
      assert.match(slug, /^[A-Za-z0-9_-]+$/);
      assert.ok(!slug.includes("="), "base64url must not have padding");
    }
  });

  it("produces distinct tokens", () => {
    const seen = new Set<string>();
    for (let i = 0; i < 5000; i++) {
      seen.add(generatePublicSlug());
    }
    assert.equal(seen.size, 5000, "all generated slugs must be unique");
  });

  it("regex accepts both base64url tokens and migration-backfilled hex slugs", () => {
    assert.match("Xk9qR2Zv7mNa", PUBLIC_SLUG_REGEX);
    assert.match("0abc123def4567", PUBLIC_SLUG_REGEX); // 16-hex backfill
    assert.doesNotMatch("abc", PUBLIC_SLUG_REGEX); // too short
    assert.doesNotMatch("abc def!@#", PUBLIC_SLUG_REGEX); // invalid chars
    assert.doesNotMatch("x".repeat(70), PUBLIC_SLUG_REGEX); // too long
  });
});

describe("buildPublicStatusPayload", () => {
  const row: PublicCustomerStatusRow = {
    id: "cm_internal_id",
    companyName: "Racca Sample Ltd",
    portalEnabled: true,
    ticketsCount: 1,
    productCategories: [{ id: "pc_laptop", name: "Laptop" }],
    tickets: [
      {
        ticketNo: "TKT-0001",
        status: "IN_PROGRESS",
        productCategoryName: "Laptop",
        createdAt: new Date("2026-09-01T10:00:00Z"),
        closedAt: null,
      },
    ],
  };

  it("maps open tickets and strips internal fields", () => {
    const out = buildPublicStatusPayload(row);

    assert.equal(out.ticketsCount, 1);

    // Company context preserved (no contact data anywhere)
    assert.equal(out.companyName, "Racca Sample Ltd");
    assert.deepEqual(Object.keys(out).sort(), [
      "companyName",
      "productCategories",
      "tickets",
      "ticketsCount",
    ]);

    // Internal-only fields must never leak
    assert.deepEqual(
      Object.keys(out).filter((k) => k === "id" || k === "portalEnabled"),
      [],
    );
    assert.deepEqual(Object.keys(out.tickets[0]).sort(), [
      "closedAt",
      "createdAt",
      "productCategoryName",
      "status",
      "ticketNo",
    ].sort());
    assert.ok(!JSON.stringify(out).includes("Laptop not booting"));
    assert.ok(!JSON.stringify(out).includes("SN12345"));
    assert.ok(!JSON.stringify(out).includes("CUS-0001"));

    // Contact fields must not appear anywhere in the payload
    const serialized = JSON.stringify(out).toLowerCase();
    for (const leak of ["pocName", "pocPhone", "pocEmail", "gstNumber"]) {
      assert.ok(!serialized.includes(leak), `must not leak ${leak}`);
    }
  });

  it("handles a customer with no open tickets", () => {
    const empty = buildPublicStatusPayload({
      ...row,
      ticketsCount: 0,
      tickets: [],
    });
    assert.equal(empty.ticketsCount, 0);
    assert.deepEqual(empty.tickets, []);
  });
});
