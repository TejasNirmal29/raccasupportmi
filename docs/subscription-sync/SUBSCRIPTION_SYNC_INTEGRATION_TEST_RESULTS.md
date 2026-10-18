# Bidmi–Racca Isolated Integration Test Results

Date: 2026-10-17
Environment: local Windows workstation; production systems were not contacted.

## Phase results

| Phase | Status | Expected behavior | Actual result / evidence |
|---|---|---|---|
| Environment and isolation | PARTIAL | Identify a safe, empty local PostgreSQL environment without touching existing databases. | `docker` was unavailable; ports 5432/5433 were closed; Windows service inspection was denied. PostgreSQL 18 binaries existed. A new cluster in a unique workspace scratch directory stalled during `initdb`, before a usable server was available. The incomplete directory was removed after confirming no `initdb`/`postgres` process remained. Existing data directories were not used. |
| Prisma schema/client | PARTIAL | Generate and validate clients without applying migrations. | Racca `npx prisma generate && npx prisma validate` passed. Bidmi's final rerun failed with `EPERM` removing files under `prisma/generated/prisma`; validation in that chained command did not run. Bidmi generation/validation had passed in the prior remediation verification. No DB URL was used to connect. |
| Migration chains and database constraints | BLOCKED | Apply both full migration chains to isolated empty DBs and inspect tables/indexes/FKs/rollback. | No isolated PostgreSQL server was available; no migration or database query ran. |
| Signed service-to-service workflow | BLOCKED | Exercise real HMAC-signed HTTP requests between isolated Bidmi and Racca instances. | No isolated databases or backend pair were started. Unit signature checks are not service integration. |
| Concurrency | BLOCKED | Verify transaction locks and outbox worker claims under concurrent PostgreSQL activity. | No database-backed concurrency test ran. Source policy tests are not a substitute. |
| Retry and missing-request recovery | POLICY UNIT PASS / INTEGRATION BLOCKED | Bound retries, preserve evidence, surface missing IDs, and permit controlled recovery without stale revisions overwriting newer ones. | Added a 12-attempt dead-letter threshold, exponential delay capped at 24 hours, exact Racca missing-ID acknowledgements, retained batch/error history, and organization-scoped procurement-admin inspection/requeue endpoints. Bidmi policy tests pass for the attempt threshold/backoff/history. Real Racca HTTP acknowledgements, tenant authorization, restart, retry and requeue were not exercised. |
| Browser E2E | BLOCKED | Verify admin plan change through UI, outbox, Racca state, and customer permissions. | No browser E2E was run; frontend builds only validate compilation/bundling. |
| Regression builds/tests | PASS except Bidmi Prisma regeneration | Keep source suites and builds green. | Exact commands and counts are in `SUBSCRIPTION_SYNC_TEST_MATRIX.md`. |

## Executed verification commands

| Repository / directory | Command | Result |
|---|---|---|
| Bidmi `backend/` | `npm run typecheck` | PASS |
| Bidmi `backend/` | `npm test` | PASS — 84 tests |
| Bidmi `backend/` | `npm run build` | PASS |
| Bidmi `backend/` | `npx prisma generate && npx prisma validate` | FAIL — `EPERM` while removing generated client files; validation did not run in the final attempt |
| Racca `backend/` | `npm run typecheck` | PASS |
| Racca `backend/` | `npm test` | PASS — 151 tests |
| Racca `backend/` | `npm run build` | PASS |
| Racca `backend/` | `npx prisma generate && npx prisma validate` | PASS |
| Bidmi `frontend/` | `npm run build` | PASS with existing Vite `__dirname` warning |
| Racca `frontend/` | `npm run build` | PASS |

The changed Racca source/docs diff check passed. The full Racca diff check reports trailing whitespace in pre-existing modified generated Prisma files; those files were not edited to avoid disturbing unrelated generated/user changes. Bidmi's Git metadata was not accessible as a work tree in this environment, so its diff check and status could not be independently verified in this pass. No commit, push, deployment, production connection, production migration, or secret inspection occurred.

## Remaining evidence required

Use dedicated empty local databases with confirmed non-production connection endpoints. Apply the full versioned migrations, inspect constraints/indexes, run signed HTTP and deterministic concurrency/failure scenarios, compare both databases after each case, and execute browser E2E. Do not mark the integration criteria complete based only on this document's offline tests.
