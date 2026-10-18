# Bidmi–Racca Subscription Sync Remediation Report

Date: 2026-10-17
Status: **P1 source fixes implemented; production readiness remains NO-GO pending isolated runtime verification.**

## Remediation summary

1. **Ordering:** Bidmi subscription changes increment a positive monotonic `syncVersion`; the version is included in request snapshots and every subscription-sync batch. Racca applies only strictly newer versions to eligible open rows. Signed request upserts preserve newer stored subscription fields when an older request arrives later.
2. **Plan/selection race:** Bidmi plan configuration and offer selection share a per-organization PostgreSQL advisory transaction lock; selection conditionally transitions only a response-ready request. Racca locks inbox rows in deterministic order before re-reading status/snapshot, and selection callbacks cannot reopen terminal requests or replace a different selected tier.
3. **Durability and recovery:** Bidmi persists versioned batches in `iravya_procurement_sync_outbox` in the same transaction as the subscription update and local entitlement refresh. A scheduled `SKIP LOCKED` worker retries with exponential backoff up to 24 hours and moves a batch to `DEAD` after 12 failed attempts, retaining its payload and bounded failure history. Racca returns exact missing request IDs. Tenant-scoped procurement-admin endpoints expose unresolved batches and allow controlled requeue. Platform messaging no longer tells operators to save the plan again.

Business rules retained: Bidmi is authoritative; TRIAL/SILVER expose L1, GOLD exposes L1/L2, PLATINUM exposes L1/L2/L3; only the current active subscription is authoritative for buyer actions, including start/end date checks; selected/in-progress/completed Racca records are not rewritten by subscription sync.

## Verification status

Executed checks are recorded in `SUBSCRIPTION_SYNC_TEST_MATRIX.md`. Bidmi backend typecheck, 84 tests, and build passed; Racca backend typecheck, 151 tests, build, Prisma generation, and validation passed; both frontend builds passed. Bidmi's final Prisma regeneration attempt failed with Windows `EPERM` removing generated client files (an earlier generation/validation passed). No PostgreSQL listener was available; Docker was missing, service inspection was denied, and a fresh PostgreSQL 18 cluster attempt stalled. No migration, signed HTTP integration, concurrency test, or browser E2E was run.

The two local repositories had pre-existing dirty and untracked files; those were preserved. No production database, deployment, environment variable, secret, or server was accessed or changed.

## Production decision

**NO-GO for production deployment today.** Source fixes and offline retry-policy tests are in place, but isolated migration/API/concurrency and application E2E criteria remain unmet. Bidmi Prisma client regeneration also needs a clean successful rerun. Before GO: provision confirmed isolated Bidmi/Racca PostgreSQL test databases; apply each full migration chain; run signed delivery, reversed/out-of-order updates, downgrade/selection races, retry/dead-letter/requeue, worker restart/lost-ack/429/5xx, replay/tamper, rollback, and batch-boundary scenarios; run browser E2E; then deploy compatible code in safe order (Racca's additive missing-ID acknowledgement before Bidmi's strict consumer). Do not apply these migrations to production as part of this remediation session.
