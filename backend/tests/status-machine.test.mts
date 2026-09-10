import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { QuotationStatus } from "@prisma/client.ts";
import { evaluateStatusTransition } from "../src/modules/quotations/status-transitions.mts";

describe("quotation status machine", () => {
  it("forces create to DRAFT only", () => {
    assert.equal(
      evaluateStatusTransition(null, QuotationStatus.DRAFT, false).ok,
      true,
    );
    const bad = evaluateStatusTransition(null, QuotationStatus.ACCEPTED, true);
    assert.equal(bad.ok, false);
    if (!bad.ok) assert.match(bad.message, /DRAFT/);
  });

  it("allows DRAFT ↔ SENT for editors", () => {
    assert.equal(
      evaluateStatusTransition(
        QuotationStatus.DRAFT,
        QuotationStatus.SENT,
        false,
      ).ok,
      true,
    );
    assert.equal(
      evaluateStatusTransition(
        QuotationStatus.SENT,
        QuotationStatus.DRAFT,
        false,
      ).ok,
      true,
    );
  });

  it("blocks ACCEPTED/REJECTED via PATCH even with approve permission", () => {
    const accepted = evaluateStatusTransition(
      QuotationStatus.SENT,
      QuotationStatus.ACCEPTED,
      true,
    );
    assert.equal(accepted.ok, false);
    if (!accepted.ok) {
      assert.equal(accepted.status, 400);
      assert.match(accepted.message, /approve\/reject/);
    }

    const rejected = evaluateStatusTransition(
      QuotationStatus.DRAFT,
      QuotationStatus.REJECTED,
      true,
    );
    assert.equal(rejected.ok, false);
    if (!rejected.ok) assert.match(rejected.message, /approve\/reject/);
  });

  it("allows EXPIRED → DRAFT / SENT so expired quotes can be revived", () => {
    assert.equal(
      evaluateStatusTransition(
        QuotationStatus.EXPIRED,
        QuotationStatus.DRAFT,
        false,
      ).ok,
      true,
    );
    assert.equal(
      evaluateStatusTransition(
        QuotationStatus.EXPIRED,
        QuotationStatus.SENT,
        false,
      ).ok,
      true,
    );
  });

  it("blocks system-only transitions via update", () => {
    const result = evaluateStatusTransition(
      QuotationStatus.SENT,
      QuotationStatus.EXPIRED,
      true,
    );
    assert.equal(result.ok, false);
    if (!result.ok) assert.match(result.message, /Invalid quotation status/);
  });
});
