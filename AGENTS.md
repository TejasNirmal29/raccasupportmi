# RaccaSupportMi Agent Instructions

These instructions govern every coding agent working in this repository. They
describe enforced project constraints and the current CI pipeline. If this file
and `.github/workflows/deploy*.yml` disagree, treat CI as runtime truth, stop
before risky work, and propose an update to this file.

## 1. Project and Repository

- RaccaSupportMi (Racca CRM) supports tickets, warranty, quotations and POs,
  inventory, attendance/leave, and a technician field portal.
- Monorepo roots: `backend/`, `frontend/`, `infra/`, and `data/`.
- CI and production builds use Node 20.
- Backend and frontend have separate `package.json` files. Run app commands from
  the corresponding directory, never from the repository root.
- Preserve unrelated user changes in the working tree. Do not reformat or
  rewrite unrelated files.

## 2. Operating Modes

### Plan and Discovery

- Inspect the current implementation before proposing a solution.
- Ask a clarifying question only when ambiguity materially changes product
  behavior, scope, security, privacy, schema, permissions, data, or deployment.
  Otherwise state reasonable assumptions and proceed.
- Before a multi-file edit, list the initially expected files. Update that list
  if discovery changes the scope.
- Before schema, RBAC, public API, sensitive data, or infrastructure changes,
  state the plan, trust boundary, and blast radius explicitly.

### Implementation

- Make the smallest cohesive change that satisfies the acceptance criteria.
- Follow existing architecture, naming, UI patterns, error handling, and import
  aliases. Do not add a library or design system without explicit approval.
- Delegate only concrete, independent work when doing so improves quality or
  latency. The primary agent owns integration, conflict resolution, verification,
  and the final report.
- Never hand-edit generated files. Regenerate them through the owning tool.
- Do not commit, push, publish, deploy, or change external systems unless the
  user explicitly requests that action.

### Review and Diagnosis

- Review requests are read-only unless the user separately requests fixes.
- Findings must be evidence-based and include `path:line`, triggering scenario,
  impact, and a concrete correction. Prioritize correctness, security, privacy,
  data integrity, accessibility, and meaningful performance risk over style.
- Diagnose requests identify and explain the confirmed cause before changing
  code. Do not implement a fix unless the request includes implementation.

## 3. Verification Matrix

Run checks according to the files changed:

- Prisma schema changed: from `backend/`, run `npx prisma generate` immediately;
  include a real migration; then run all backend checks below.
- Backend code changed: from `backend/`, run in order:
  1. `npm run typecheck`
  2. `npm test`
  3. `npm run build`
- Frontend code changed: from `frontend/`, run `npm run build` (or the explicitly
  requested staging/production variant).
- Cross-stack feature: run both complete backend and frontend sequences.
- Documentation/OpenCode configuration only: validate syntax, resolved OpenCode
  configuration, agent discovery, and the changed diff; app builds are not
  required unless app behavior was also changed.

Do not claim a check passed unless it ran and exited successfully. If the
environment blocks a check, report the exact command, error, and unverified
scope. Never substitute bare `node --test` for the backend wrapper.

The frontend has no supported lint script/configuration. Do not run `npx eslint`.
Use the Vite build for validation; a targeted `npx esbuild src/<file>
--outfile=NUL` (Windows) may be used only as a quick syntax check.

## 4. Backend Architecture

- Express 5 with ESM TypeScript (`.mts`), Zod, Prisma/PostgreSQL, multer,
  ExcelJS/xlsx, PDFKit, and pino-http.
- Default module shape: `backend/src/modules/<kebab-case>/router.mts` plus
  `service.mts`; some established modules intentionally differ. `BulkCustomer`
  is the intentional CamelCase exception.
- Use aliases from `backend/tsconfig.json` (`@/*`, `@lib/*`, `@modules/*`,
  `@middlewares/*`, `@utils/*`, `@prisma/*`, etc.) instead of deep relative
  import chains.
- Express 5 propagates rejected async handlers to error middleware. Do not add
  redundant try/catch blocks solely for propagation.
- API roots `/api/v1` and `/api/v2` are configured in
  `backend/src/configs/main.mts`; health is `/api/v1/health`.
- PDF work must preserve TeX Gyre Termes fonts; read
  `backend/src/fonts/README.md` first.

## 5. Frontend Architecture and UX

- React 18, Vite 6, Redux Toolkit, redux-thunk, redux-persist, RTK Query-style
  APIs, React Router, and Ant Design.
- Vite aliases are defined in `frontend/vite.config.js`; editor aliases are in
  `frontend/jsconfig.json`. Check both before adding or changing an alias.
- API definitions live under `frontend/src/redux/api/`; feature state lives under
  `frontend/src/redux/features/`.
- Admin and technician portals have separate layout/view trees. Inspect both
  before assuming a shared behavior or component is sufficient.
- Match existing components and visual language. For every changed flow, cover
  responsive layout, keyboard/focus behavior, labels, validation, and loading,
  empty, error, disabled, and success states.
- Accessibility is an acceptance criterion, not optional polish.

## 6. Authorization and Sensitive Data

Backend middleware is authoritative; frontend gates provide user experience
only.

- Core RBAC: `backend/src/lib/module-permissions.mts`.
- Enforcement helpers: `requireModulePermission` and related middleware in
  `backend/src/middlewares/authMiddleware.mts`.
- Frontend routing: `frontend/src/navigation/routes/`, wired through
  `frontend/src/navigation/index.jsx` using module/quotation gates.
- Semantic permission-policy or protected-route changes must inspect and, where
  required, update backend enforcement, frontend UX gates, and tests together.
- Deletes are System-Admin-only unless the established policy is explicitly
  redesigned and approved.
- Technicians remain self/branch scoped according to the backend resolver and
  `TECH_ALLOWED_MODULES` clamp.

The auth slice is persisted, so permission grants can become stale. Preserve the
design invariant that server permissions are validated once per browser page
session before a protected gate decides, including users with zero grants, while
background refreshes must not remount active route UI. Do not simplify this
without regression coverage.

Never expose or print secret values. OpenCode read permissions deny `.env` and
`.env.*` files while allowing documented `.env.example` files.

## 7. Prisma and Database Changes

- Schema: `backend/prisma/schema.prisma`.
- Generated client: `backend/prisma/generated/prisma/*`, imported through
  `@prisma/*` (for example `@prisma/client.ts`). Never hand-edit it.
- Every schema change requires an immediate `npx prisma generate` and a checked-in
  migration file.
- Use `npm run db:setup:dev` for the normal local migrate/generate/seed workflow.
- Never use `db push`, destructive migration shortcuts, reset, or manual shared
  staging/production migration as a substitute for versioned migrations.
- Container startup applies `prisma migrate deploy` before the backend starts.

## 8. Local Development

- Backend: `cd backend`; `npm run dev`; runtime env is loaded from
  `.env.${NODE_ENV}`. Variable names are documented in root `.env.example`.
- Frontend: `cd frontend`; `npm run dev`; Vite defaults to port 5173.
- Prefer `rg` when installed. On Windows PowerShell, use `Select-String` and
  `Get-ChildItem` as fallbacks. Use `NUL`, not `/dev/null`, for esbuild output.
- Keep scratch artifacts outside the repo, preferably under
  `C:\Users\tejas\AppData\Local\Temp\opencode`.
- Harmless LF/CRLF warnings are expected on the primary Windows machine.

## 9. Infrastructure and Deployment Safety

Server work is read-only by default. A user request to inspect is not approval
to mutate. Any operation changing Docker, nginx, server files, databases,
images, containers, volumes, CI state, or environment values requires explicit
approval for the exact operation.

### Production

- Trigger/source: `.github/workflows/deploy.yml` on `main`.
- Host root: `/opt/racca`; Compose project: `racca`; file:
  `/opt/racca/docker-compose.yml`.
- Owned containers only: `racca_uploads_init`, `racca_database`,
  `racca_migrate`, `racca_storage`, `racca_backend`, `racca_frontend`, and
  `racca_backup`.
- Production URL: `https://crm.raccainfotech.com`.

### Staging

- Trigger/source: `.github/workflows/deploy-staging.yml` on `staging`.
- Host root: `/opt/racca-staging`; file:
  `/opt/racca-staging/docker-compose.staging.yml`.
- Owned containers only: `staging_uploads_init`, `staging_database`,
  `staging_migrate`, `staging_storage`, `staging_backend`, `staging_frontend`,
  and `staging_backup`.
- Current configured URL: `https://iravya.tejasnirmal.dev`.

Never inspect or modify another project's resources. Never run host-wide prune
commands. Never run `docker compose down`, `docker stop`, `docker kill`,
`docker rm`, container/volume/system/image prune, rollback, restart, or nginx
reload without exact approval. Pin approved Compose work to the correct project,
file, directory, and named Racca services. Before deployment, validate the owned
service set. On failed health checks, collect scoped evidence and stop.

Known safety gap: the current staging workflow still uses `docker compose down`
and host-wide `docker image prune -f`. Do not copy or manually execute those
steps; remediation requires a separately reviewed infrastructure change.

Key references: `infra/FIRST_DEPLOY.md`, `STAGING.md`,
`EXPORT_INTEGRATION_GUIDE.md`, `infra/nginx/sites-available/racca.conf`, and
`infra/nginx/snippets/security-headers.conf`.

## 10. OpenCode Agent Routing

The authoritative OpenCode runtime defaults are in `opencode.json`; each agent's
model, mode, prompt, and least-privilege permissions live only in
`.opencode/agents/<name>.md`. Do not duplicate volatile model mappings here.

- `build` (primary): implementation and integration owner.
- `plan` (primary): read-only product/technical planning.
- `explore`: read-only repository tracing.
- `routine`: bounded, low-risk implementation following an existing pattern.
- `review`: independent code review.
- `debug`: evidence-driven complex diagnosis and scoped fixes.
- `architect`: read-only architecture and cross-cutting design.
- `product`: read-only outcomes, workflows, scope, and acceptance criteria.
- `uiux`: read-only usability, responsive design, and accessibility.
- `qa`: read-only risk-based test strategy and verification.
- `security`: read-only threat, authorization, privacy, and exposure analysis.
- `general`: read-only explanations and lightweight research.

Only `build`, `routine`, and `debug` may edit. Advisory agents must deny edits
and subagent delegation. Shell permissions follow least privilege; destructive
Git, database, Docker, deployment, and secret-related commands require explicit
approval regardless of agent role.

Recommended substantial-feature flow:

`PRODUCT/EXPLORE → PLAN/ARCHITECT/UIUX/SECURITY as needed → BUILD → QA/REVIEW → VERIFY`

Use only the roles that materially improve the task; do not create process for
its own sake.

## 11. Final Response

Lead with the outcome. Include changed files, checks actually run, unresolved
failures or test gaps, and material risks. Keep the response concise unless the
user requests detail. End with one prioritized suggestion when it would improve
the product or engineering workflow.
