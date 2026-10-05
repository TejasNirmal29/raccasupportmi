import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  createAuthSessionId,
  isAuthSessionActive,
  legacyAuthSessionId,
} from "../src/modules/auth/session.mts";

describe("auth session identity and validation", () => {
  it("creates opaque unique IDs and stable IDs for legacy bearer tokens", () => {
    const id = createAuthSessionId();
    assert.match(id, /^[0-9a-f-]{36}$/i);

    const legacyId = legacyAuthSessionId("signed-bearer-token");
    assert.equal(legacyId, legacyAuthSessionId("signed-bearer-token"));
    assert.notEqual(legacyId, legacyAuthSessionId("another-token"));
    assert.ok(!legacyId.includes("signed-bearer-token"));
  });

  it("accepts only an unrevoked, unexpired session belonging to the actor", () => {
    const now = new Date("2026-10-05T00:00:00Z");
    const active = {
      userId: "user-1",
      technicianId: null,
      expiresAt: new Date("2026-10-05T01:00:00Z"),
      revokedAt: null,
    };

    assert.equal(
      isAuthSessionActive(active, { id: "user-1", role: "SUPER_ADMIN" }, now),
      true,
    );
    assert.equal(
      isAuthSessionActive(active, { id: "user-2", role: "SUPER_ADMIN" }, now),
      false,
    );
    assert.equal(
      isAuthSessionActive(active, { id: "user-1", role: "TECHNICIAN" }, now),
      false,
    );
    assert.equal(
      isAuthSessionActive(
        { ...active, revokedAt: now },
        { id: "user-1", role: "SUPER_ADMIN" },
        now,
      ),
      false,
    );
    assert.equal(
      isAuthSessionActive(
        { ...active, expiresAt: now },
        { id: "user-1", role: "SUPER_ADMIN" },
        now,
      ),
      false,
    );
  });
});
