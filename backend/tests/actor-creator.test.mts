import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { ActorType, Role, SuperAdminLevel } from "@prisma/client.ts";
import type { JWTPayload } from "../src/lib/jwt.mts";
import {
  dualCreatorFields,
  resolveActorType,
  userOnlyCreatorId,
} from "../src/utils/actor-creator.mts";

function actor(partial: Pick<JWTPayload, "id" | "role">): JWTPayload {
  return {
    id: partial.id,
    name: "Test",
    role: partial.role,
    isSystemAdmin: false,
    superAdminLevel:
      partial.role === Role.SUPER_ADMIN ? SuperAdminLevel.LEVEL_1 : null,
    tokenVersion: 0,
  };
}

describe("actor creator fields", () => {
  it("maps technician to createdByTechId for dual-creator entities", () => {
    const tech = actor({ id: "tech_cuid_001", role: Role.TECHNICIAN });
    assert.deepEqual(dualCreatorFields(tech), {
      createdByUserId: null,
      createdByTechId: "tech_cuid_001",
    });
    assert.equal(resolveActorType(tech), ActorType.TECHNICIAN);
    assert.equal(userOnlyCreatorId(tech), null);
  });

  it("maps super admin to createdByUserId (never tech FK)", () => {
    const user = actor({ id: "user_cuid_001", role: Role.SUPER_ADMIN });
    assert.deepEqual(dualCreatorFields(user), {
      createdByUserId: "user_cuid_001",
      createdByTechId: null,
    });
    assert.equal(resolveActorType(user), ActorType.USER);
    assert.equal(userOnlyCreatorId(user), "user_cuid_001");
  });
});
