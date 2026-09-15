// src/modules/customer/public-slug.mts
//
// Public, shareable customer status-link tokens (slug).
// - NOT a password, but it IS the only thing needed to view a customer's
//   open ticket status publicly, so it must be long and cryptographically
//   random (72 bits => ~62^n-equivalent unguessability).
// - Regenerate to revoke a previously shared link.
import { randomBytes } from "node:crypto";
import type {
  PublicCustomerStatus,
  PublicCustomerStatusRow,
} from "./interface.mts";

export const PUBLIC_SLUG_LENGTH = 12;

// base64url charset [A-Za-z0-9_-]; 9 random bytes => exactly 12 chars, no padding.
// Also accepts migration-backfilled lowercase-hex slugs (e.g. `0abc...`) — they
// share the same charset subset so one regex covers both.
export const PUBLIC_SLUG_REGEX = /^[A-Za-z0-9_-]{8,64}$/;

/** Generate a new cryptographically-random public slug (12 chars, 72 bits). */
export function generatePublicSlug(): string {
  return randomBytes(9).toString("base64url");
}

/**
 * Map a customer and its open tickets into the public status payload.
 * Pure function (no DB access) so it can be unit-tested with a fixture.
 * Keeps the public view to support status details only.
 */
export function buildPublicStatusPayload(
  row: PublicCustomerStatusRow,
): PublicCustomerStatus {
  return {
    companyName: row.companyName,
    ticketsCount: row.ticketsCount,
    productCategories: row.productCategories,
    tickets: row.tickets.map((t) => ({
      ticketNo: t.ticketNo,
      status: t.status,
      productCategoryName: t.productCategoryName,
      createdAt: t.createdAt,
      closedAt: t.closedAt,
    })),
  };
}
