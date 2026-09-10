import { QuotationStatus } from "@prisma/client.ts";

/** Status changes editors may make without approve permission. */
export const EDIT_TRANSITIONS: Partial<
  Record<QuotationStatus, QuotationStatus[]>
> = {
  [QuotationStatus.DRAFT]: [QuotationStatus.SENT],
  [QuotationStatus.SENT]: [QuotationStatus.DRAFT],
  [QuotationStatus.EXPIRED]: [QuotationStatus.DRAFT, QuotationStatus.SENT],
};

/**
 * ACCEPTED / REJECTED must go through approval endpoints (audit + approval rows).
 * Kept for documentation / tests of the dedicated approve path only.
 */
export const APPROVE_TRANSITIONS: Partial<
  Record<QuotationStatus, QuotationStatus[]>
> = {
  [QuotationStatus.DRAFT]: [
    QuotationStatus.ACCEPTED,
    QuotationStatus.REJECTED,
  ],
  [QuotationStatus.SENT]: [
    QuotationStatus.ACCEPTED,
    QuotationStatus.REJECTED,
  ],
};

/** Pure transition check used by PATCH create/update/bulk (not approve endpoints). */
export function evaluateStatusTransition(
  from: QuotationStatus | null,
  to: QuotationStatus,
  _canApprove: boolean,
): { ok: true } | { ok: false; status: number; message: string } {
  if (from === to) return { ok: true };

  if (from === null) {
    if (to !== QuotationStatus.DRAFT) {
      return {
        ok: false,
        status: 400,
        message: "New quotations must be created as DRAFT",
      };
    }
    return { ok: true };
  }

  if (EDIT_TRANSITIONS[from]?.includes(to)) return { ok: true };

  if (APPROVE_TRANSITIONS[from]?.includes(to)) {
    return {
      ok: false,
      status: 400,
      message:
        "Use the approve/reject endpoints to accept or reject a quotation",
    };
  }

  return {
    ok: false,
    status: 400,
    message: `Invalid quotation status transition: ${from} → ${to}`,
  };
}
