# Bidmi–Racca Iravya Procurement Subscription Sync Architecture

Audit date: 2026-10-17
Scope: source-level review of `J:\Iravya\Bidmi` and this Racca repository. This document describes code inspected in the local working trees; it does not assert that those trees are deployed.

## System map

```text
Bidmi Platform organization detail
  PUT /api/v1/platform/organizations/:id/iravya-procurement
    → platform controller
    → configureSubscription()
      → Bidmi subscription row (authoritative tier/status)
      → under a per-organization advisory lock, increment subscription syncVersion
      → atomically refresh local offer-tier snapshots and persist ≤100-row outbox batches
      → attempt immediate delivery; scheduled worker retries durable pending batches
      → signed POST to Racca /api/v1/iravya-procurement/webhook/subscription-sync
        → validate DTO → verify HMAC/timestamp → transactionally claim delivery
        → lock inbox rows in stable order and apply only newer versions to open rows
      → return updated / missing / skipped counts and exact missing request IDs
      → retry with capped exponential delay; dead-letter after 12 failed attempts
      → procurement admin can inspect/requeue tenant-scoped unresolved batches
      → show queued retries in platform UI; no re-saving required
```

Relevant Bidmi files:

- `backend/src/modules/platform/router.mts`, `controller.mts`
- `backend/src/modules/iravya-procurement/service.mts`, `validation.mts`, `routes.mts`
- `backend/prisma/schema.prisma`
- `frontend/src/views/Platform/Organizations/View.jsx`

Relevant Racca files:

- `backend/src/modules/iravya-procurement/router.mts`, `controller.mts`, `service.mts`, `validation.mts`
- `backend/src/app.mts`
- `backend/prisma/schema.prisma` and `backend/prisma/migrations/`

## Ownership and tier mapping

- Bidmi is the source of truth for organization subscription status and tier, stored in `IravyaProcurementSubscription` (`iravya_procurement_subscriptions`). Buyer-facing permissions are recalculated from this current subscription by Bidmi request/list/detail/download/selection paths; they are not intended to trust an old Racca snapshot.
- Bidmi owns the service request, request items, buyer attachments, offers, subscription and customer authorization. Racca stores a linked procurement inbox row keyed uniquely by Bidmi request ID, plus Racca-side offer drafts and callback error state.
- The code maps `TRIAL` and `SILVER` to `[L1]`, `GOLD` to `[L1, L2]`, and `PLATINUM` to `[L1, L2, L3]`.
- `ACTIVE`, `SUSPENDED`, and `EXPIRED` are subscription states. Bidmi's active-subscription guard also checks start/end dates. Inactive or expired subscriptions are rejected from buyer feature paths.
- Each Bidmi subscription has a positive, monotonically increasing `syncVersion`. The subscription update, local open-request entitlement refresh, and outbox batch creation occur in one transaction. Selection and plan configuration share a per-organization PostgreSQL advisory lock.
- Bidmi refreshes open/in-flight-before-selection requests. Both send and receive paths treat `SENT_TO_RIPL` and `RESPONSE_RECEIVED` as sync-eligible; selected, in-progress, and completed work is intended to retain its historical request tier.

## Signed integration contract

The sender signs `timestamp.deliveryId.HTTP_METHOD.path[?query].body` with HMAC-SHA256. The delivery ID is also sent as `Idempotency-Key`. JSON requests are signed over the exact serialized body; offer-file uploads are signed over the uploaded file's SHA-256 digest. Both Express apps capture the JSON raw body before parsing. Receivers enforce a five-minute timestamp window and use timing-safe signature comparison. Bidmi requires HTTPS for production Racca callbacks; Racca requires HTTPS for its production Bidmi API endpoint.

Racca and Bidmi claim delivery IDs in a database transaction with the business update. The event tables have a unique delivery-key primary key; old keys are pruned after ten minutes. Subscription batches are capped at 100 in Bidmi and validated at 100 in Racca. Bidmi checks that the acknowledgement counts are nonnegative integers and sum exactly to the batch size. Retries use the same persisted payload/version; stale versions are skipped, making delivery idempotent even after the short replay-key retention window.

## Trust boundaries and limitations

- The shared HMAC secret is the server-to-server trust boundary. It is a partner-wide credential, not a per-organization credential. Secret values were not inspected.
- Browser authorization is enforced by Bidmi middleware and organization-scoped service queries. Racca's administrative procurement inbox is restricted to system administrators; inbound callbacks require the shared signature.
- Delivery remains asynchronous across two databases; the outbox gives durable at-least-once retries, not a distributed transaction. Retries back off to at most once per day before dead-lettering after 12 failed attempts. The stored batch and bounded failure history remain available for tenant-scoped admin inspection/requeue. Network/DB runtime, crash recovery, and multi-replica `SKIP LOCKED` behavior still require isolated PostgreSQL verification.
- Racca stores the subscription version in the signed request JSON snapshot. Initial/refresh request upserts preserve a newer stored subscription snapshot when an older signed request arrives later.
- No local DB was available for verification: both development connection targets resolve to `localhost:5432`, where no listener was present. Migrations were not applied.
- Both repository Git statuses were readable during remediation and both worktrees contain pre-existing unrelated changes. Those changes were preserved. No deployment status is asserted.
