#!/bin/bash
# =============================================================================
# Deploy Racca Supportmi — PRODUCTION & STAGING on same server
# 
# Usage:
#   ./deploy.sh production <version>
#   ./deploy.sh staging <version>
#   ./deploy.sh all <version>  # Deploy both + reverse proxy
# =============================================================================

set -euo pipefail

ENVIRONMENT="${1:-all}"
VERSION="${2:-$(git rev-parse --short HEAD)}"
REGISTRY="ghcr.io"
SSH_HOST="deploy@113.30.219.182"
SSH_KEY="$HOME/.ssh/deploy_key"

if [ ! -f "$SSH_KEY" ]; then
  echo "❌ SSH key not found: $SSH_KEY"
  exit 1
fi

echo "🚀 Deploying Racca Supportmi — Environment: $ENVIRONMENT, Version: $VERSION"
echo ""

# ──────────────────────────────────────────────────────────────────────────────
# Deploy Production
# ──────────────────────────────────────────────────────────────────────────────
deploy_production() {
  echo "📦 Deploying PRODUCTION..."
  
  # Copy production files
  scp -i "$SSH_KEY" infra/docker-compose.yml "$SSH_HOST:/opt/racca/docker-compose.yml"
  scp -i "$SSH_KEY" infra/storage/nginx.conf "$SSH_HOST:/opt/racca/storage/nginx.conf"
  scp -i "$SSH_KEY" .deploy/.env.production "$SSH_HOST:/opt/racca/.env.production"
  
  # Start production
  ssh -i "$SSH_KEY" "$SSH_HOST" "cd /opt/racca && \
    docker compose --env-file .env.production pull && \
    docker compose --env-file .env.production down --remove-orphans || true && \
    docker compose --env-file .env.production up -d --no-build"
  
  echo "✅ Production deployed"
}

# ──────────────────────────────────────────────────────────────────────────────
# Deploy Staging
# ──────────────────────────────────────────────────────────────────────────────
deploy_staging() {
  echo "📦 Deploying STAGING..."
  
  # Copy staging files
  scp -i "$SSH_KEY" infra/docker-compose.staging.yml "$SSH_HOST:/opt/racca/docker-compose.staging.yml"
  scp -i "$SSH_KEY" .deploy/.env.staging "$SSH_HOST:/opt/racca/.env.staging"
  
  # Start staging
  ssh -i "$SSH_KEY" "$SSH_HOST" "cd /opt/racca && \
    APP_VERSION='$VERSION' docker compose -f docker-compose.yml -f docker-compose.staging.yml --env-file .env.staging pull && \
    APP_VERSION='$VERSION' docker compose -f docker-compose.yml -f docker-compose.staging.yml --env-file .env.staging up -d --no-build"
  
  echo "✅ Staging deployed"
}

# ──────────────────────────────────────────────────────────────────────────────
# Deploy Reverse Proxy
# ──────────────────────────────────────────────────────────────────────────────
deploy_proxy() {
  echo "📦 Deploying REVERSE PROXY..."
  
  # Copy proxy files
  scp -i "$SSH_KEY" infra/docker-compose.proxy.yml "$SSH_HOST:/opt/racca/docker-compose.proxy.yml"
  scp -i "$SSH_KEY" infra/nginx/reverse-proxy.conf "$SSH_HOST:/opt/racca/nginx/reverse-proxy.conf"
  
  # Start proxy
  ssh -i "$SSH_KEY" "$SSH_HOST" "cd /opt/racca && \
    docker compose -f docker-compose.proxy.yml up -d --no-build"
  
  echo "✅ Reverse proxy deployed"
}

# ──────────────────────────────────────────────────────────────────────────────
# Run selected deployment
# ──────────────────────────────────────────────────────────────────────────────
case "$ENVIRONMENT" in
  production)
    deploy_production
    ;;
  staging)
    deploy_staging
    ;;
  all)
    deploy_production
    deploy_staging
    deploy_proxy
    ;;
  *)
    echo "❌ Unknown environment: $ENVIRONMENT"
    echo "Usage: $0 {production|staging|all} [version]"
    exit 1
    ;;
esac

echo ""
echo "=== 🎯 Access URLs ==="
echo "🌐 Production:      http://113.30.219.182/"
echo "🧪 Staging:         http://113.30.219.182/staging"
echo "📦 Prod API:        http://113.30.219.182/api/v1"
echo "🔬 Staging API:     http://113.30.219.182/staging/api/v1"
echo ""
echo "✅ Deployment complete!"
