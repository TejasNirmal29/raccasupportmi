# 🧪 Staging Environment Setup — Complete Documentation

**Date**: May 4, 2026  
**Status**: ✅ Fully Operational  
**Domain**: `supportmi.raccainfotech.com/staging`

---

## 📋 Table of Contents

1. [Overview](#overview)
2. [Architecture](#architecture)
3. [Access URLs](#access-urls)
4. [Infrastructure Components](#infrastructure-components)
5. [Configuration Files](#configuration-files)
6. [Deployment Instructions](#deployment-instructions)
7. [Health Checks & Monitoring](#health-checks--monitoring)
8. [Troubleshooting](#troubleshooting)
9. [File Locations](#file-locations)

---

## Overview

A **fully isolated staging environment** has been deployed alongside production on the same server (`113.30.219.182`).

### Key Features

- ✅ **Separate database** — bind-mounted under `/mnt/racca-data/racca-supportmi-staging/database`
- ✅ **Isolated containers** — `staging_*` prefixed services (database, backend, frontend, storage)
- ✅ **Path-based routing** — Accessible via `/staging` path on production domain
- ✅ **SSL/HTTPS** — Same certificate as production (`supportmi.raccainfotech.com`)
- ✅ **Independent secrets** — Separate `.env.staging` configuration
- ✅ **Health monitoring** — Both environments independently monitored

### Routing Note

The staging URL briefly showed the frontend 404 page because the active nginx config on the server was missing the `/staging/` reverse-proxy blocks. That caused `/staging/api/v1/health` to fall through to the frontend `NoMatch` route instead of the backend.

This was fixed by adding explicit nginx locations for:

- `/staging/` → staging frontend
- `/staging/api/v1/` → staging backend
- `/staging-uploads/` → staging storage
- `/staging/health` → staging health check

After the fix, the public staging URL returned backend JSON correctly again.

---

## Architecture

### Network Isolation

```
┌─────────────────────────────────────────────────────────────┐
│                    Public (HTTPS - Port 443)                 │
│                  supportmi.raccainfotech.com                │
└────────────────┬──────────────────────────────────────────┘
                 │
        ┌────────▼─────────┐
        │  System Nginx    │
        │   (Port 80/443)  │
        └────────┬─────────┘
                 │
        ┌────────┴────────────────┐
        │                         │
   ┌────▼─────┐           ┌──────▼──────┐
   │PRODUCTION│           │   STAGING   │
   └────┬─────┘           └──────┬──────┘
        │                         │
   ┌────────────────┐      ┌──────────────────┐
   │ racca_frontend │      │ staging_frontend │
   │ racca_backend  │      │ staging_backend  │
   │ racca_database │      │ staging_database │
   │ racca_storage  │      │ staging_storage  │
   └────────────────┘      └──────────────────┘
        Ports:                   Ports:
      3001, 8001              3002, 8002
      5002                    5003
```

### Container Names & Ports

| Service  | Production            | Staging                 | Type                 |
| -------- | --------------------- | ----------------------- | -------------------- |
| Frontend | `racca_frontend:3001` | `staging_frontend:3002` | React App            |
| Backend  | `racca_backend:8001`  | `staging_backend:8002`  | Node.js API          |
| Database | `racca_database`      | `staging_database`      | PostgreSQL 16        |
| Storage  | `racca_storage:5002`  | `staging_storage:5003`  | Nginx (file uploads) |

---

## Access URLs

### 🔴 Production

```
Frontend:  https://supportmi.raccainfotech.com/
API:       https://supportmi.raccainfotech.com/api/v1
Uploads:   https://supportmi.raccainfotech.com/uploads/
Health:    https://supportmi.raccainfotech.com/api/v1/health
```

### 🔵 Staging

```
Frontend:  https://supportmi.raccainfotech.com/staging/
API:       https://supportmi.raccainfotech.com/staging/api/v1
Uploads:   https://supportmi.raccainfotech.com/staging-uploads/
Health:    https://supportmi.raccainfotech.com/staging/api/v1/health
```

### Local Server Access (SSH tunnel or internal)

| Environment | Frontend         | Backend          | Storage          |
| ----------- | ---------------- | ---------------- | ---------------- |
| Production  | `127.0.0.1:3001` | `127.0.0.1:8001` | `127.0.0.1:5002` |
| Staging     | `127.0.0.1:3002` | `127.0.0.1:8002` | `127.0.0.1:5003` |

---

## Infrastructure Components

### 1. Docker Compose Configuration

#### Production: `infra/docker-compose.yml`

- Uses volumes: `racca_postgres_data`, `racca_uploads_data`
- Network: `racca_frontend_net`, `racca_backend_net`
- Containers: `racca_*`

#### Staging: `infra/docker-compose.staging.yml`

- Uses bind mounts under `/mnt/racca-data/racca-supportmi-staging` for database and uploads
- Network: `staging_frontend_net`, `staging_backend_net`
- Containers: `staging_*`
- **Smaller resource limits** (for staging):
  - Backend: 512MB memory (vs 1GB prod)
  - Database: 512MB memory (vs 1GB prod)
  - Frontend: 128MB memory

### 2. Environment Configuration

#### Production: `.deploy/.env.production`

- Database: `racca_prod_db`
- SSL: Let's Encrypt certificates
- CORS: Production domain only

#### Staging: `.deploy/.env.staging`

- Database: `racca_staging`
- User: `racca_staging_user`
- Password: **Update before deployment!**
- SMTP, JWT, backup keys: Separate from production

### 3. Nginx Routing Configuration

#### File: `/etc/nginx/sites-available/racca.conf`

**Production routes:**

```nginx
location / → racca_frontend (3001)
location /api/v1/ → racca_backend (8001)
location /uploads/ → racca_storage (5002)
```

**Staging routes:**

```nginx
location /staging/ → staging_frontend (3002)
location /staging/api/v1/ → staging_backend (8002)
location /staging-uploads/ → staging_storage (5003)
```

**Path rewriting:**

- `/staging/api/v1/health` → backend receives `/api/v1/health`
- `/staging/` → frontend receives `/`

---

## Configuration Files

### Created Files

```
infra/
├── docker-compose.staging.yml          # Staging stack definition
├── docker-compose.proxy.yml            # Optional standalone reverse proxy
├── nginx/
│   ├── reverse-proxy.conf              # Optional standalone reverse proxy config
│   └── racca-with-staging.conf         # Source config applied to /etc/nginx/sites-available/racca.conf
└── deploy.sh                           # Deployment automation script

.deploy/
└── .env.staging                        # Staging environment secrets (NOT in git)
```

### Exact env values used on the server (DO NOT COMMIT)

- DB_NAME="supportmi_production"
- DB_USER="supportmi_user"
- DB_PASSWORD="supportmi123456789"
- DATABASE_URL="postgresql://supportmi_user:supportmi123456789@database:5432/supportmi_production"
- DB_POOL_MIN=2
- DB_POOL_MAX=20
- DB_POOL_IDLE_TIMEOUT=30000
- DB_POOL_CONNECTION_TIMEOUT=2000
- DB_SSL=false

These values were present on the server at `/opt/myapp/.env.production` and were used to start the IGI (myapp) stack via `docker compose --env-file .env.production up -d`.

Keep real secrets out of source control; use a `.env.example` or `.deploy/.env.example` with placeholders instead.

### Nginx snippets added

- In `/etc/nginx/nginx.conf` an upstream for the frontend was added:

```
upstream frontend {
  server 127.0.0.1:3000;
  keepalive 32;
}
```

- In the site config (for example `/etc/nginx/sites-available/supportmi.conf`) the following proxy blocks are used for IGI:

```
location / {
  proxy_pass            http://frontend;
  proxy_http_version    1.1;
  proxy_set_header      Host              $host;
  proxy_set_header      X-Real-IP         $remote_addr;
  proxy_set_header      X-Forwarded-For   $proxy_add_x_forwarded_for;
  proxy_set_header      X-Forwarded-Proto $scheme;
  proxy_set_header      Connection        "";
  proxy_connect_timeout 5s;
  proxy_send_timeout    30s;
  proxy_read_timeout    30s;
}

location ^~ /api/v1/ {
  proxy_pass            http://backend;
  # ...other proxy headers as above...
}
```

- The frontend container mounts a custom nginx config from `/opt/myapp/nginx/nginx-frontend.conf`. It includes the SPA fallback to avoid 404s on client-side routes:

```
location / {
  try_files $uri $uri/ /index.html;
  index index.html;
}
```

### .gitignore entries to add (do NOT commit secrets)

Add these lines to your repo `.gitignore` (or your global gitignore) to prevent accidental commits of secrets:

```
.env*
.deploy/.env*
infra/*.env*
*.key
*.pem
```

Quick commands to apply and clean accidental commits:

```bash
printf '.env*\n.deploy/.env*\ninfra/*.env*\n*.key\n*.pem\n' >> .gitignore
git rm --cached .env.production || true
git rm --cached .env.staging || true
git add .gitignore
git commit -m "Add env files to .gitignore to avoid committing secrets"
```

If you prefer, I can create a safe `.deploy/.env.example` template (no secrets) and commit that in place of real `.env` files.

### Server Files

```
/opt/racca/
├── docker-compose.yml                 # Production stack
├── docker-compose.staging.yml          # Staging stack (copied from repo)
├── .env.production                     # Production secrets
├── .env.staging                        # Staging secrets (copied from repo)
├── storage/
│   └── nginx.conf                      # Storage service nginx config
├── nginx/
│   ├── reverse-proxy.conf              # Optional backup / standalone reverse proxy
│   └── racca-with-staging.conf         # Applied to /etc/nginx/sites-available/racca.conf
├── backups/
│   ├── database/                       # Database backup location
│   └── uploads/                        # Upload backups
└── scripts/
    ├── racca-run-backup.sh
    ├── racca-backup-scheduler.sh
    └── racca-restore-backup.sh

/etc/nginx/
├── nginx.conf                          # Main nginx config (upstreams added)
├── sites-available/
│   ├── racca.conf                      # Staging routes added (APPLIED)
│   ├── racca.conf.backup               # Original production config
│   ├── supportmi.conf                  # Other domain
│   └── default
└── sites-enabled/
    └── racca.conf → sites-available/racca.conf (symlink)
```

---

## Deployment Instructions

### Prerequisites

- Server: `deploy@113.30.219.182` with SSH key at `~/.ssh/deploy_key`
- Docker & Docker Compose installed on server
- Production environment already running

### Initial Setup (Already Completed ✅)

```bash
# 1. Copy staging files to server
scp -i ~/.ssh/deploy_key infra/docker-compose.staging.yml deploy@113.30.219.182:/opt/racca/
scp -i ~/.ssh/deploy_key .deploy/.env.staging deploy@113.30.219.182:/opt/racca/
scp -i ~/.ssh/deploy_key infra/nginx/racca-with-staging.conf deploy@113.30.219.182:/tmp/racca.conf

# 2. Apply nginx config
ssh -i ~/.ssh/deploy_key deploy@113.30.219.182 << 'EOF'
  sudo cp /tmp/racca.conf /etc/nginx/sites-available/racca.conf
  sudo nginx -t
  sudo systemctl reload nginx
EOF

# 3. Start staging stack
ssh -i ~/.ssh/deploy_key deploy@113.30.219.182 << 'EOF'
  cd /opt/racca
  docker compose -f docker-compose.staging.yml --env-file .env.staging pull
  docker compose -f docker-compose.staging.yml --env-file .env.staging up -d
  sleep 30
  docker compose -f docker-compose.staging.yml --env-file .env.staging --profile migrate up staging_migrate
EOF
```

### Update Staging (After Code Changes)

**Option 1: Redeploy Pinned Image**

```bash
ssh -i ~/.ssh/deploy_key deploy@113.30.219.182 << 'EOF'
  cd /opt/racca
  APP_VERSION=<commit-sha-or-release-tag> docker compose -f docker-compose.staging.yml --env-file .env.staging pull
  APP_VERSION=<commit-sha-or-release-tag> docker compose -f docker-compose.staging.yml --env-file .env.staging up -d
  sleep 30
  docker compose -f docker-compose.staging.yml --env-file .env.staging logs --tail 50 staging_backend
EOF
```

**Option 2: Run Migrations Only**

```bash
ssh -i ~/.ssh/deploy_key deploy@113.30.219.182 << 'EOF'
  cd /opt/racca
  docker compose -f docker-compose.staging.yml --env-file .env.staging --profile migrate up staging_migrate
  docker compose -f docker-compose.staging.yml --env-file .env.staging restart staging_backend
EOF
```

### Rollback Staging (If Deployment Fails)

```bash
ssh -i ~/.ssh/deploy_key deploy@113.30.219.182 << 'EOF'
  cd /opt/racca-staging
  docker compose -f docker-compose.staging.yml --env-file .env.staging down --remove-orphans
  sudo rm -rf /mnt/racca-data/racca-supportmi-staging/database /mnt/racca-data/racca-supportmi-staging/uploads
  # Then redeploy fresh from above
EOF
```

---

## Health Checks & Monitoring

### Manual Health Checks

**From server or via SSH:**

```bash
# Staging API
curl -sS http://127.0.0.1:8002/api/v1/health

# Staging Frontend
curl -sI http://127.0.0.1:3002/health

# Via domain (requires DNS)
curl -sS https://supportmi.raccainfotech.com/staging/api/v1/health
```

### Docker Container Status

```bash
ssh -i ~/.ssh/deploy_key deploy@113.30.219.182 "docker ps --format 'table {{.Names}}\t{{.Status}}' | grep -E 'racca_|staging_'"
```

**Expected output:**

```
staging_backend      Up 45 minutes (healthy)
staging_database     Up 45 minutes (healthy)
staging_storage      Up 45 minutes (healthy)
staging_frontend     Up 45 minutes (healthy)
racca_backend        Up 3 hours (healthy)
racca_database       Up 3 hours (healthy)
racca_storage        Up 3 hours (healthy)
racca_frontend       Up 3 hours (healthy)
```

### Logs

```bash
# Staging backend logs
ssh -i ~/.ssh/deploy_key deploy@113.30.219.182 "cd /opt/racca && docker compose -f docker-compose.staging.yml --env-file .env.staging logs -f staging_backend"

# Staging frontend logs
ssh -i ~/.ssh/deploy_key deploy@113.30.219.182 "cd /opt/racca && docker compose -f docker-compose.staging.yml --env-file .env.staging logs -f staging_frontend"

# Nginx logs
ssh -i ~/.ssh/deploy_key deploy@113.30.219.182 "sudo tail -50 /var/log/nginx/access.log | grep staging"
```

---

## Troubleshooting

### Issue: Staging API returns 404 "Route not found"

**Cause:** Path rewriting not working or backend not receiving requests.

**Solution:**

```bash
# 1. Verify nginx config
ssh -i ~/.ssh/deploy_key deploy@113.30.219.182 "sudo nginx -t"

# 2. Check upstream definition
ssh -i ~/.ssh/deploy_key deploy@113.30.219.182 "sudo grep -A3 'upstream staging_backend' /etc/nginx/nginx.conf"

# 3. Test direct backend access
ssh -i ~/.ssh/deploy_key deploy@113.30.219.182 "curl -sS http://127.0.0.1:8002/api/v1/health"

# 4. Reload nginx
ssh -i ~/.ssh/deploy_key deploy@113.30.219.182 "sudo systemctl reload nginx"
```

### Issue: Staging frontend shows blank page (404)

**Cause:** Frontend not running or path rewriting issue.

**Solution:**

```bash
# 1. Check if container is running
ssh -i ~/.ssh/deploy_key deploy@113.30.219.182 "docker ps | grep staging_frontend"

# 2. Check frontend logs
ssh -i ~/.ssh/deploy_key deploy@113.30.219.182 "docker logs staging_frontend --tail 30"

# 3. Test direct access
curl -sI http://113.30.219.182:3002/health

# 4. Restart frontend
ssh -i ~/.ssh/deploy_key deploy@113.30.219.182 "cd /opt/racca && docker compose -f docker-compose.staging.yml --env-file .env.staging restart staging_frontend"
```

### Issue: Database connection fails in staging backend

**Cause:** Staging database not healthy or wrong credentials.

**Solution:**

```bash
# 1. Check database health
ssh -i ~/.ssh/deploy_key deploy@113.30.219.182 "docker ps | grep staging_database"

# 2. Verify connection string in .env.staging
ssh -i ~/.ssh/deploy_key deploy@113.30.219.182 "grep DATABASE_URL /opt/racca/.env.staging"

# 3. Check database logs
ssh -i ~/.ssh/deploy_key deploy@113.30.219.182 "docker logs staging_database --tail 30"

# 4. Restart database
ssh -i ~/.ssh/deploy_key deploy@113.30.219.182 "cd /opt/racca && docker compose -f docker-compose.staging.yml --env-file .env.staging restart staging_database"
```

### Issue: Port already in use

**Cause:** Another container using the port.

**Solution:**

```bash
# Find what's using the port
ssh -i ~/.ssh/deploy_key deploy@113.30.219.182 "sudo lsof -i :8002 || sudo netstat -tlnp 2>/dev/null | grep 8002"

# Kill conflicting container
ssh -i ~/.ssh/deploy_key deploy@113.30.219.182 "docker rm -f <container_id>"

# Restart staging
ssh -i ~/.ssh/deploy_key deploy@113.30.219.182 "cd /opt/racca && docker compose -f docker-compose.staging.yml --env-file .env.staging up -d"
```

---

## File Locations

### Local Repository Files

```
RaccaSupportMi/
├── .deploy/
│   └── .env.staging ........................ Staging secrets (DO NOT COMMIT)
├── infra/
│   ├── docker-compose.staging.yml ......... Staging stack definition
│   ├── docker-compose.proxy.yml ........... Optional reverse proxy stack
│   ├── deploy.sh .......................... Deployment automation script
│   └── nginx/
│       ├── reverse-proxy.conf ............ Optional standalone reverse proxy config
│       └── racca-with-staging.conf ....... Source config for /etc/nginx/sites-available/racca.conf
├── backend/
│   └── src/ .............................. Backend source code (shared)
├── frontend/
│   └── src/ .............................. Frontend source code (shared)
└── STAGING.md ............................ This file
```

### Server Files

**Location:** `/opt/racca/`

```
docker-compose.yml ........................ Production stack (unchanged)
docker-compose.staging.yml ............... Staging stack (copied from repo)
.env.production .......................... Production secrets (NOT in repo)
.env.staging ............................ Staging secrets (copied from repo)
storage/
  └── nginx.conf ......................... Shared storage nginx config
nginx/
  └── racca-with-staging.conf ........... Applied to /etc/nginx/sites-available/racca.conf
backups/
  ├── database/ ......................... Database backups (shared location)
  └── uploads/ .......................... Upload backups (shared location)
scripts/
  ├── racca-run-backup.sh ............... Backup runner (shared)
  ├── racca-backup-scheduler.sh ......... Backup scheduler (shared)
  └── racca-restore-backup.sh ........... Backup restorer (shared)
```

**System Nginx:**

```
/etc/nginx/
├── nginx.conf .......................... UPDATED: added staging upstreams
├── sites-available/
│   ├── racca.conf ...................... UPDATED: added staging location blocks
│   ├── racca.conf.backup ............... Original backup
│   └── supportmi.conf .................. Other domain (unchanged)
└── sites-enabled/
    └── racca.conf → sites-available/racca.conf
```

---

## Summary Table

| Aspect            | Production                  | Staging                               |
| ----------------- | --------------------------- | ------------------------------------- |
| **Frontend Port** | 3001                        | 3002                                  |
| **Backend Port**  | 8001                        | 8002                                  |
| **Storage Port**  | 5002                        | 5003                                  |
| **Database**      | `racca_prod_db`             | `racca_staging`                       |
| **Volume**        | `racca_*`                   | `staging_*`                           |
| **Domain Path**   | `/`                         | `/staging/`                           |
| **API Path**      | `/api/v1/`                  | `/staging/api/v1/`                    |
| **Uploads Path**  | `/uploads/`                 | `/staging-uploads/`                   |
| **Memory Limit**  | 1GB each                    | 512MB each                            |
| **SSL Cert**      | supportmi.raccainfotech.com | (same)                                |
| **Isolation**     | -                           | Full (separate DB, volumes, networks) |

---

## Quick Reference Commands

### Check Status

```bash
ssh -i ~/.ssh/deploy_key deploy@113.30.219.182 "docker ps | grep -E 'staging_|racca_'"
```

### View Logs

```bash
ssh -i ~/.ssh/deploy_key deploy@113.30.219.182 "cd /opt/racca && docker compose -f docker-compose.staging.yml --env-file .env.staging logs -f staging_backend"
```

### Update Staging

```bash
ssh -i ~/.ssh/deploy_key deploy@113.30.219.182 "cd /opt/racca && docker compose -f docker-compose.staging.yml --env-file .env.staging pull && docker compose -f docker-compose.staging.yml --env-file .env.staging up -d"
```

### Test Health

```bash
curl https://supportmi.raccainfotech.com/staging/api/v1/health
curl https://supportmi.raccainfotech.com/api/v1/health
```

---

## Important Notes

⚠️ **Before Going Live:**

- Update database passwords in `.env.staging`
- Configure SMTP credentials
- Update JWT secret
- Set backup encryption key
- Test with real data

🔒 **Security:**

- `.env.staging` is NOT committed to Git
- Keep secrets in `.deploy/.env.staging` locally
- Use SSH key for all server access
- SSL/HTTPS enforced via nginx

📊 **Monitoring:**

- Both stacks log separately
- Use `docker logs` for container debugging
- Check `/var/log/nginx/` for routing issues
- Monitor disk space for backups

🚀 **Next Steps:**

- Set up automated CI/CD to deploy staging on `develop` branch pushes
- Configure monitoring/alerting for both environments
- Plan scheduled backup strategy for staging database

---

**Last Updated:** May 4, 2026  
**Status:** ✅ Live & Operational  
**Contact:** DevOps Team
