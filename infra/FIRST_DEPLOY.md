# First-time staging server bootstrap

One-time setup on the staging host before GitHub Actions can deploy. CI runs as the deploy user **without sudo**; it verifies directories exist and fails with pointers back to this doc if not.

## Paths

| Path | Purpose |
|------|---------|
| `/opt/racca-staging` | App root (`docker-compose.staging.yml`, `.env.staging`, `storage/`) |
| `/mnt/racca-data/racca-supportmi-staging` | Persistent data (`DATA_ROOT` in `.env.staging`) |

Required under `DATA_ROOT`:

- `database/` — Postgres data (uid **70**, mode **700**)
- `uploads/` and `uploads/tickets/proofs/` — app uploads (uid **1001**)
- `backups/`, `backups/database/`, `backups/uploads/` — backup output

## One-time commands (run as admin with sudo)

Replace `deploy` with your CI SSH user if different.

```bash
DEPLOY_USER=deploy
ROOT=/opt/racca-staging
DATA=/mnt/racca-data/racca-supportmi-staging

sudo mkdir -p "$ROOT/storage"
sudo chown -R "$DEPLOY_USER:$DEPLOY_USER" "$ROOT"

sudo mkdir -p \
  "$DATA/database" \
  "$DATA/uploads/tickets/proofs" \
  "$DATA/backups/database" \
  "$DATA/backups/uploads"

sudo chown -R 70:70 "$DATA/database"
sudo chown -R 1001:1001 "$DATA/uploads"
sudo chmod 700 "$DATA/database"
```

## Security notes

- Do **not** grant the deploy user `NOPASSWD: ALL` or broad passwordless sudo.
- `.env.staging` is copied with mode `644` so SCP from the GitHub Action works; the deploy step sets `chmod 600` on the server after copy.
- Required GitHub secrets are checked in `.github/workflows/deploy-staging.yml` before deploy.

## After bootstrap

Push to the `staging` branch (or run the workflow manually). The pipeline will:

1. Build and push images to GHCR
2. Copy compose, nginx config, and `.env.staging` to `/opt/racca-staging`
3. Run `prisma migrate deploy` via the `staging_migrate` profile
4. Start services and health-check backend (`:8002`) and frontend (`:3002`)

Staging URL: https://iravya.tejasnirmal.dev
