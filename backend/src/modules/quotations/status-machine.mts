import type { QuotationStatus } from "@prisma/client.ts";
import { AppError } from "@/middlewares/error.middleware.mts";
import type { JWTPayload } from "@/lib/jwt.mts";
import {
  hasQuotationPermission,
  loadQuotationPermsForActor,
} from "./permissions.mts";
import { evaluateStatusTransition } from "./status-transitions.mts";

export {
  EDIT_TRANSITIONS,
  APPROVE_TRANSITIONS,
  evaluateStatusTransition,
} from "./status-transitions.mts";

/**
 * Enforce quotation status transitions on create/update/bulk.
 * ACCEPTED / REJECTED require approve permission; CONVERTED is
 * system-only (convert endpoints). EXPIRED may be revived to DRAFT/SENT.
 * Create is always DRAFT (including technicians with access).
 */
export async function assertQuotationStatusTransition(
  from: QuotationStatus | null,
  to: QuotationStatus,
  actor: Pick<JWTPayload, "id" | "role">,
): Promise<void> {
  let canApprove = false;
  const perms = await loadQuotationPermsForActor(actor);
  if (perms) {
    canApprove = hasQuotationPermission(perms, "approve");
  }

  const result = evaluateStatusTransition(from, to, canApprove);
  if (!result.ok) {
    throw new AppError(result.message, result.status);
  }
}
