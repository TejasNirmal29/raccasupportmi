# Bidmi–Racca Subscription Sync Production Readiness

Decision date: 2026-10-17
Decision: **NO-GO**

## Why deployment is blocked

The P1 source changes and offline regression suites are in place, but required evidence is incomplete:

- No isolated PostgreSQL test server could be started. Docker was unavailable; normal local ports were closed; service inspection was denied; a fresh PostgreSQL 18 `initdb` attempt stalled before producing a usable server.
- Neither full migration chain has been applied to an isolated database in this verification pass. Foreign keys, constraints, indexes, transaction rollback, and actual migration compatibility remain unverified.
- No signed HTTP integration, concurrency, retry/restart, replay/rollback, or browser E2E test ran.
- Bidmi's final Prisma client regeneration failed with Windows `EPERM` while removing generated files. It needs a clean successful rerun before deployment.
- Bidmi Git status/diff could not be verified in this environment; Racca has pre-existing dirty/untracked files that were preserved.

## Implemented source safeguards

- Bidmi subscription revisions are monotonic, and Racca ignores stale/equal versions and preserves selected/history records.
- Subscription configuration, local entitlement refresh, and durable outbox creation are atomic in Bidmi.
- Outbox work is claimed with `SKIP LOCKED`; retries back off up to 24 hours and dead-letter after 12 failed attempts.
- The batch payload and bounded failure evidence are retained. Racca returns missing request IDs; procurement admins can inspect/requeue within their own organization. Requeued events remain subject to Racca's revision guard.
- HMAC and policy unit tests pass; they do not establish real database or network behavior.

## Required gates before reconsidering GO

1. Provision verified isolated Bidmi and Racca PostgreSQL databases; record safe connection identity without recording credentials.
2. Regenerate/validate Bidmi Prisma successfully; apply both full migration chains only to those isolated databases and inspect constraints/indexes/FKs.
3. Run real signed HTTP cases for subscription upgrades/downgrades, tier policy, older/equal/conflicting revisions, duplicate delivery, tampered HMAC, expiry, batches of 1/100/101, missing IDs, and cross-tenant requeue denial.
4. Run deterministic PostgreSQL concurrency and rollback tests for downgrade/selection, status transitions, concurrent subscription changes, multiple workers, lost acknowledgements, restart, 429/5xx, timeout, dead-letter, and controlled recovery.
5. Deploy compatible code in safe order (Racca's additive missing-ID acknowledgement first, then Bidmi's strict acknowledgement consumer); run browser E2E through plan change → outbox → Racca update → customer authorization, and record both database states.
6. Verify deployment compatibility/order, backups, monitoring/alerting for `DEAD` batches, and an operator procedure for resolving missing request IDs.
7. Review both repository diffs and pre-existing dirty changes before any release action.

No production database, production migration, server, deployment, commit, push, or environment configuration was touched for this readiness assessment.
