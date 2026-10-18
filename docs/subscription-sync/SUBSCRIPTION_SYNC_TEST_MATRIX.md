# Bidmi–Racca Subscription Sync Verification Matrix

Date: 2026-10-17. Results separate code-level checks from database/runtime evidence.

| Scenario | Coverage/status | Evidence or gap |
|---|---|---|
| TRIAL/SILVER → L1; GOLD → L1/L2; PLATINUM → L1/L2/L3 | UNIT PASS | Bidmi policy test. |
| Start/end and subscription-state validity | UNIT PASS | Bidmi boundary tests; equality at end date remains active, matching prior implementation. |
| Newer revision then delayed older/equal revision | UNIT PASS | Racca monotonic policy; actual PostgreSQL writes still need integration test. |
| Subscription update and offer selection transaction serialization | SOURCE FIXED / DB TEST BLOCKED | Shared per-organization advisory lock and conditional state write; requires concurrent DB test. |
| Selection callback versus Racca subscription sync | SOURCE FIXED / DB TEST BLOCKED | Deterministic row locks, current-state re-read, selected/terminal state guards; requires concurrent DB test. |
| Older request upsert arriving after newer subscription callback | SOURCE FIXED / DB TEST BLOCKED | Racca preserves newer stored subscription fields; requires webhook DB test. |
| Durable batch after process restart | SOURCE FIXED / DB TEST BLOCKED | Versioned outbox, `SKIP LOCKED` claim, stale PROCESSING lease recovery; requires isolated PostgreSQL restart test. |
| 429/5xx/network failure retry and lost acknowledgement | PARTIAL | Existing short retry plus durable outbox/backoff; fault-injection and crash-after-commit tests not run. |
| Missing Racca IDs, retry limit, durable error evidence, and controlled requeue | POLICY UNIT PASS / DB TEST BLOCKED | Bidmi policy tests verify 12-attempt dead-lettering, max 24-hour backoff, and bounded retained history. Racca now returns exact missing IDs; tenant-scoped procurement-admin endpoints list/requeue dead batches. No live HTTP/DB recovery test was possible. |
| Malformed/oversized batch; duplicate IDs | DTO UNIT PASS | Racca zod contract tests cover batch bound/duplicates; outbox invalid payload is retained as DEAD. |
| HMAC exact request, body/path tampering, timestamp expiry, weak key, missing raw body | UNIT PASS | Racca signature tests. |
| Replay claim and transaction rollback | NOT RUN | Requires isolated PostgreSQL and signed HTTP request test. |
| Batch size 100 and >100 splitting | SOURCE ONLY | Sender chunks at 100; no DB/API boundary run. |
| Cross-tenant authorization and production key agreement | NOT RUN | Requires authenticated/runtime and deployment configuration verification. |
| Full two-application browser-to-database workflow | BLOCKED | No isolated PostgreSQL was available; fresh cluster initialization stalled. No migration/API/browser run. |

## Commands executed

Record commands here only after they exit successfully. Source typecheck and test results from the remediation session are listed below; final builds are reported after completion.

| Application | Command | Result |
|---|---|---|
| Bidmi backend | `npx prisma generate` | PASS — local generated client refreshed from schema. |
| Bidmi backend | `npx prisma validate` | PASS — schema valid. |
| Bidmi backend | `npm run typecheck` | PASS after remediation. |
| Bidmi backend | `npm test` | PASS — 84 tests, including subscription mapping/date-policy and bounded outbox retry tests. |
| Bidmi backend | `npm run build` | PASS. |
| Bidmi backend | `npx prisma generate && npx prisma validate` | BLOCKED/FAIL on final rerun: Prisma generation exited with Windows `EPERM` while removing generated client files; validation did not run in that command. Earlier remediation session had generated/validated successfully. |
| Bidmi backend | `npx prisma validate` | PASS when run separately after the generation failure. |
| Racca backend | `npm run typecheck` | PASS. |
| Racca backend | `npm test` | PASS — 151 tests, including revision/state and HMAC tests. |
| Racca backend | `npm run build` | PASS. |
| Racca backend | `npx prisma generate && npx prisma validate` | PASS — generated client and schema validation. |
| Bidmi frontend | `npm run build` | PASS — Vite emitted existing `__dirname` native-config-loader warning. |
| Racca frontend | `npm run build` | PASS. |
| PostgreSQL 18 isolated cluster | `initdb` / `pg_ctl` on dedicated scratch path | BLOCKED — initialization stalled before a usable server; incomplete scratch directory was removed. |
| Git diff checks | `git diff --check` | Changed Racca source/docs scope PASS. Full Racca diff reports trailing whitespace in pre-existing modified generated Prisma files. Bidmi BLOCKED because Git reported the directory is not a work tree in this environment. |

No database migration was applied. No production or live synchronization was run.
