// Shared User vs Technician creator / audit actor helpers.

import { ActorType } from "@prisma/client.ts";
import type { JWTPayload } from "@/lib/jwt.mts";

export function resolveActorType(actor: JWTPayload): ActorType {
  return actor.role === "TECHNICIAN" ? ActorType.TECHNICIAN : ActorType.USER;
}

/** Map JWT actor to createdByUserId / createdByTechId FK fields. */
export function dualCreatorFields(actor: JWTPayload): {
  createdByUserId: string | null;
  createdByTechId: string | null;
} {
  if (actor.role === "TECHNICIAN") {
    return { createdByUserId: null, createdByTechId: actor.id };
  }
  return { createdByUserId: actor.id, createdByTechId: null };
}

/** Entities that only have createdByUserId (no tech column yet). */
export function userOnlyCreatorId(actor: JWTPayload): string | null {
  return actor.role === "TECHNICIAN" ? null : actor.id;
}
