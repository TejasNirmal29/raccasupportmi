# Bidmi–Racca Subscription Sync Security Audit

Audit date: 2026-10-17. This is a source review, not a penetration test. No secret values or production records were read.

## Controls observed

- HMAC-SHA256 covers timestamp, delivery ID, method, URL path/query, and exact JSON body. Upload callbacks bind the signature to the uploaded file digest.
- Both backends preserve raw JSON bytes for verification, require a fresh timestamp (five-minute window), validate signature shape/length, and use `timingSafeEqual`.
- Bidmi requires HTTPS for production Racca callbacks and for public attachment URLs; Racca requires HTTPS for production Bidmi URLs.
- Webhook delivery claims use a unique DB key in the same transaction as the update. The replay table is indexed by creation time and is pruned after ten minutes.
- Racca validates a maximum 100 subscription updates and rejects duplicate request IDs within one batch. It returns exact IDs for missing requests; Bidmi verifies acknowledgement counts/IDs and retains unresolved identifiers in the outbox evidence.
- The subscription callback DTO requires a positive version. Racca signature verification is covered by unit tests for exact-body/path signatures, tampering, stale timestamps, weak secrets, and missing raw bytes.
- Buyer reads, uploads, offer selection, and file downloads in Bidmi are scoped to the authenticated organization and current subscription. Trial/inactive subscription file uploads are rejected server-side.
- Upload handling applies a 10 MB limit, extension/MIME checks, content validation, and virus scanning when enabled; secure runtime fails closed if scanning is unavailable.
- Racca admin UI/API is role- and system-admin-gated. Inbound webhook routes use the shared HMAC contract.

## Findings and remediation status

### P1 — Out-of-order subscription callbacks can leave Racca with a stale tier — SOURCE FIXED

Bidmi now increments `syncVersion`, includes it in initial request payloads and signed sync batches, and persists those batches in the outbox. Racca locks rows, compares incoming/current versions, skips stale/equal events, and preserves newer subscription fields when an older request upsert arrives later. The pure ordering policy has reversed-order regression coverage.

Remaining verification: PostgreSQL row-lock behavior and real HMAC-delivery ordering are not exercised without the isolated DB/API setup.

### P1 — Plan downgrade and offer selection are not atomic — SOURCE FIXED

Bidmi now uses the same per-organization transaction advisory lock for plan configuration and offer selection, and the selection write is conditional on the request still being response-ready. Racca serializes sync and selection callbacks on the inbox row and accepts selection only for open rows or an idempotent replay of the same selected tier.

Remaining verification: no live concurrent transaction test was run; unit coverage verifies the state/version policy, not PostgreSQL lock scheduling.

### P1 — Subscription sync has no durable retry/reconciliation — SOURCE FIXED; RUNTIME UNVERIFIED

Bidmi atomically stores versioned batches in an outbox with the subscription update, and a scheduled worker claims due work via PostgreSQL `SKIP LOCKED`. Retries back off up to 24 hours and dead-letter after 12 failed attempts. The payload and bounded failure evidence are retained; tenant-scoped procurement admins can inspect and manually requeue dead batches. Racca reports exact missing request IDs. The UI informs the operator that retry is automatic; older revisions remain protected by Racca's monotonic version guard.

Remaining verification: outbox claim/retry/restart, unauthorized cross-tenant admin access, missing-ID acknowledgment, requeue, and lost-ack fault injection require an isolated PostgreSQL/API test harness and were not run. The inspection/requeue endpoints are API-level; an operator-facing frontend screen is not part of this change.

### P2 — Integration has no contract-level security/runtime tests — PARTIALLY ADDRESSED

Bidmi now has mapping/date-policy tests. Racca adds revision/status policy tests and direct HMAC validation tests, alongside existing DTO tests. Neither app yet has isolated DB-backed webhook replay, rollback, multi-batch, outbox restart, or full browser-to-database integration coverage.

Remaining verification: add isolated HTTP/database tests with synthetic organizations and requests, replay/rollback/fault injection, and end-to-end browser coverage when dedicated test databases/accounts are available.

## Security status

HMAC code paths are locally unit-tested for signature correctness and tampering. Production key agreement, actual replay transaction behavior, runtime tenant isolation, migration application, and deployed version compatibility remain UNVERIFIED. No security PASS or production GO is claimed.
