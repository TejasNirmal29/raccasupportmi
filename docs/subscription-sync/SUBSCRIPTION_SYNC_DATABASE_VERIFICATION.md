# Bidmi–Racca Subscription Sync Database Verification

Audit date: 2026-10-17. Schema/migration inspection plus isolated database provisioning attempt; no database rows were queried or modified.

## Relevant persistence

### Bidmi (authoritative source)

- `IravyaProcurementSubscription` maps to `iravya_procurement_subscriptions`, unique by `organizationId`; it stores `status`, `tier`, dates, catalog, and request limit.
- `IravyaServiceRequest` maps to `iravya_service_requests`, belongs to an organization, stores workflow status and selected tier, and has a unique `(organizationId, requestCode)` pair. `availableOfferTiers` is a snapshot refreshed from the current subscription for supported flows.
- Request items, request attachments, offers, and offer attachments have request foreign keys and cascade behavior.
- Bidmi adds `sync_version` to the authoritative subscription and a `iravya_procurement_sync_outbox` table with organization/version/batch uniqueness, due-work index, status/attempt/version checks, and organization cascade. Migration: `20261017120000_iravya_subscription_sync_outbox`.

### Racca (counterpart inbox)

- `IravyaProcurementRequest` maps to `iravya_procurement_requests`; `bidmiRequestId` is unique, and `status/updatedAt` and `requestCode` are indexed.
- The full signed Bidmi request/subscription snapshot is stored as JSON. Offer drafts are JSON. Racca does not own the organization subscription.
- `IravyaProcurementWebhookEvent` maps to `iravya_procurement_webhook_events`; the idempotency key is the primary key and creation time is indexed.
- Racca migration files present in this working tree: `20261015150000_iravya_procurement_inbox` and `20261016170000_iravya_webhook_replay_protection`. Both were untracked at audit time, so they are not established as committed/applied migrations.

## Transaction behavior found in source

- Racca inserts the delivery key and updates request snapshots in a Prisma transaction. A duplicate key returns conflict; a transaction failure should roll back both the event claim and request updates.
- Racca processes each subscription batch in one transaction and returns `updated`, `missing`, and `skipped` totals.
- Bidmi subscription persistence, local request snapshot refresh, and durable sync-batch creation are atomic in one database transaction. Remote delivery remains outside that transaction by design; the worker claims batches using row locks with `SKIP LOCKED`, retries with exponential backoff up to 24 hours, and dead-letters after 12 failed attempts while retaining the batch and failure history. Procurement admins can inspect and manually requeue dead batches through organization-scoped endpoints.
- Racca locks inbox rows in stable order before re-reading status and snapshot, and conditionally updates only open statuses. The signed JSON payload stores `subscriptionVersion`; lower/equal versions are skipped. Request upserts also preserve a newer stored subscription sub-snapshot.
- Bidmi selection and plan configuration use the same per-organization advisory lock so selection is authorized against one serialized subscription state.

## Runtime database verification

BLOCKED. Ports 5432 and 5433 had no local listener. Docker was unavailable, and Windows service-manager access was denied, so existing PostgreSQL services/data directories were not inspected or reused. PostgreSQL 18 binaries were present; a fresh cluster initialization stalled before creating a usable server. The incomplete, uniquely named scratch cluster was stopped/confirmed inactive and removed. No migrations were applied and no synthetic records were created. Production migration state and live row consistency were not inspected.

Required safe follow-up:

1. Provision a dedicated local PostgreSQL instance with empty test databases for both applications; verify it is not an SSH tunnel or production proxy.
2. Run each project's migration status command against that isolated DB.
3. Seed unique synthetic organizations, subscriptions, requests, offers, and attachments.
4. Exercise synchronization and concurrency/failure scenarios; compare stored versions/status/counts.
5. Remove only those synthetic records using scoped IDs, then verify cleanup.

No production data repair or migration is authorized by this audit.

## Recovery procedure

Migrations have no automated down migration. In an isolated test environment, recovery is to discard only the dedicated test databases and recreate them from empty, then replay the checked-in migration chain. For any future production migration, take and verify a database backup first; use a reviewed forward-fix migration for schema/data issues. Do not run reset, rollback, or manual SQL against production as part of this verification.
