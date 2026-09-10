import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  expiredBeforeDateFilter,
  isPastValidityDate,
  pickExpiredReviveStatus,
  shouldAutoReviveExpired,
  startOfUtcDay,
} from "../src/modules/quotations/quotation-validity.mts";
import { QuotationStatus } from "@prisma/client.ts";

describe("quotation validity / expire calendar day", () => {
  it("keeps quote valid through the entire validUntil calendar day", () => {
    const validUntil = new Date(Date.UTC(2026, 7, 1)); // 1 Aug 2026
    // Same calendar day, after midnight — must NOT expire.
    const asOfAfternoon = new Date(Date.UTC(2026, 7, 1, 18, 30, 0));
    assert.equal(isPastValidityDate(validUntil, asOfAfternoon), false);

    // 01:00 cron on validUntil day — must NOT expire.
    const asOfCron = new Date(Date.UTC(2026, 7, 1, 1, 0, 0));
    assert.equal(isPastValidityDate(validUntil, asOfCron), false);
  });

  it("expires starting the calendar day after validUntil", () => {
    const validUntil = new Date(Date.UTC(2026, 7, 1));
    const nextDay = new Date(Date.UTC(2026, 7, 2, 1, 0, 0));
    assert.equal(isPastValidityDate(validUntil, nextDay), true);
  });

  it("expiredBeforeDateFilter uses UTC start-of-day for Prisma lt compare", () => {
    const asOf = new Date(Date.UTC(2026, 7, 2, 1, 0, 0));
    const filter = expiredBeforeDateFilter(asOf);
    assert.equal(filter.toISOString(), "2026-08-02T00:00:00.000Z");

    const validUntil = new Date(Date.UTC(2026, 7, 1));
    assert.ok(validUntil.getTime() < filter.getTime());

    const stillValid = new Date(Date.UTC(2026, 7, 2));
    assert.equal(stillValid.getTime() < filter.getTime(), false);
  });

  it("startOfUtcDay strips time components", () => {
    const d = new Date(Date.UTC(2026, 6, 31, 23, 59, 59));
    assert.equal(startOfUtcDay(d).toISOString(), "2026-07-31T00:00:00.000Z");
  });

  it("auto-revives EXPIRED when validUntil is still current", () => {
    const validUntil = new Date(Date.UTC(2026, 7, 10));
    const asOf = new Date(Date.UTC(2026, 7, 5));
    assert.equal(
      shouldAutoReviveExpired(QuotationStatus.EXPIRED, validUntil, asOf),
      true,
    );
    assert.equal(
      shouldAutoReviveExpired(QuotationStatus.SENT, validUntil, asOf),
      false,
    );
  });

  it("pickExpiredReviveStatus prefers pre-expire SENT", () => {
    assert.equal(
      pickExpiredReviveStatus({
        lastFromStatusBeforeExpire: QuotationStatus.SENT,
      }),
      QuotationStatus.SENT,
    );
    assert.equal(
      pickExpiredReviveStatus({
        lastFromStatusBeforeExpire: QuotationStatus.DRAFT,
      }),
      QuotationStatus.DRAFT,
    );
    assert.equal(
      pickExpiredReviveStatus({ sentAt: new Date() }),
      QuotationStatus.SENT,
    );
    assert.equal(pickExpiredReviveStatus({}), QuotationStatus.DRAFT);
  });

  it("does not auto-revive when validUntil is still past", () => {
    const validUntil = new Date(Date.UTC(2026, 7, 1));
    const asOf = new Date(Date.UTC(2026, 7, 5));
    assert.equal(
      shouldAutoReviveExpired(QuotationStatus.EXPIRED, validUntil, asOf),
      false,
    );
  });
});
