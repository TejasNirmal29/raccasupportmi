import type { JWTPayload } from "@/lib/jwt.mts";
import { resolveActorType } from "@/utils/actor-creator.mts";
import { resolveFromSignOff } from "@/modules/quotations/from-signoff.mts";

/**
 * Resolve per-PO signatory fields, preferring explicit/saved values and falling
 * back to quotation settings + actor contact via resolveFromSignOff.
 */
export function resolvePurchaseOrderSignOff(options: {
  actor: JWTPayload;
  settings: {
    signatoryName?: string | null;
    signatoryTitle?: string | null;
    companyPhone?: string | null;
    companyEmail?: string | null;
  };
  actorContact: {
    phone?: string | null;
    email?: string | null;
    designation?: string | null;
  };
  input?: {
    fromName?: string | null;
    fromTitle?: string | null;
    fromPhone?: string | null;
    fromEmail?: string | null;
  };
}) {
  const { actor, settings, actorContact, input } = options;
  return resolveFromSignOff({
    actor,
    actorType: resolveActorType(actor),
    body: {
      fromName: input?.fromName?.trim() || settings.signatoryName?.trim() || null,
      fromTitle: input?.fromTitle?.trim() || settings.signatoryTitle?.trim() || null,
      fromPhone:
        input?.fromPhone?.trim() ||
        actorContact.phone?.trim() ||
        settings.companyPhone?.trim() ||
        null,
      fromEmail:
        input?.fromEmail?.trim() ||
        actorContact.email?.trim() ||
        settings.companyEmail?.trim() ||
        null,
    },
    profileContact: actorContact,
  });
}
