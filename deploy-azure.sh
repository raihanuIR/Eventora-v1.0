#!/usr/bin/env bash
# ==============================================================================
# Eventora — One-Command Azure Ubuntu VM Setup & Update Script
#
# First-time setup (with free automatic HTTPS via Caddy):
#   chmod +x deploy-azure.sh
#   ./deploy-azure.sh your-name.southeastasia.cloudapp.azure.com
#
# Future updates (preserves all database data):
#   ./deploy-azure.sh
# ==============================================================================
set -euo pipefail

DOMAIN="${1:-}"
REPO_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$REPO_DIR"

echo "==> [1/5] Checking swap & Docker installation..."
if [ "$(swapon --show | wc -l)" -eq 0 ] && [ ! -f /swapfile ]; then
  echo "Adding 2 GB swapfile (prevents out-of-memory during Expo Web build on 1 GB RAM VMs like B2ats_v2)..."
  sudo fallocate -l 2G /swapfile || sudo dd if=/dev/zero of=/swapfile bs=1M count=2048
  sudo chmod 600 /swapfile
  sudo mkswap /swapfile
  sudo swapon /swapfile
  echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab >/dev/null
fi

if ! command -v docker >/dev/null 2>&1; then
  echo "Installing Docker..."
  curl -fsSL https://get.docker.com | sudo sh
  sudo usermod -aG docker "$USER" || true
fi

# Use plain `docker` when this user may (docker group, or root); otherwise fall back to sudo. This lets a key-based
# deploy run without a sudo password.
if docker info >/dev/null 2>&1; then DOCKER="docker"; else DOCKER="sudo --preserve-env=DOCKER_CONFIG,API_IMAGE,WEB_IMAGE docker"; fi

echo "==> [2/5] Preparing environment (.env)..."
if [ ! -f .env ]; then
  SECRET="$(openssl rand -hex 32)"
  cat > .env <<EOF
JWT_SECRET=${SECRET}
ADMIN_EMAIL=eastwest1822@gmail.com
GOOGLE_CLIENT_ID=868415687430-7d3bucbgsbecskhmq5pmmsbiiqr9tjms.apps.googleusercontent.com
PAYMENT_PROVIDER=sandbox
DB_PASSWORD=$(openssl rand -hex 24)
EOF
  echo "Created .env with generated JWT_SECRET and ADMIN_EMAIL=eastwest1822@gmail.com"
fi

echo "==> [3/5] Pulling latest code & updating containers..."
if [ -d .git ]; then
  git pull --ff-only origin main || true
fi
if [ -n "${API_IMAGE:-}" ] && [ -n "${WEB_IMAGE:-}" ]; then
  # Images were built in GitHub Actions: only download and run them (building here exhausts a 1 GB VM).
  export API_IMAGE WEB_IMAGE
  $DOCKER compose pull api web
  $DOCKER compose up -d --no-build
  # Drop images that are no longer used and are over a week old, so the disk does not fill up.
  $DOCKER image prune -af --filter "until=168h" >/dev/null || true
else
  $DOCKER compose up --build -d
fi

echo "==> [4/5] Ensuring database schema is initialized (existing data is preserved)..."
for _ in $(seq 1 20); do
  if $DOCKER compose exec -T db pg_isready -U eventora >/dev/null 2>&1; then
    break
  fi
  sleep 2
done

$DOCKER compose exec -T db psql -U eventora -d eventora < apps/api-py/schema.sql >/dev/null

VENUE_COUNT="$($DOCKER compose exec -T db psql -U eventora -d eventora -tAc "SELECT COUNT(*) FROM venues;" | tr -d '[:space:]')"
# Demo data (and demo accounts with a public password) only when explicitly asked: add SEED_DEMO=1 to .env for a demo VM.
if [ "${VENUE_COUNT:-0}" = "0" ] && grep -q '^SEED_DEMO=1' .env 2>/dev/null; then
  echo "First run detected (0 venues) and SEED_DEMO=1 — seeding demo venues, events and demo accounts..."
  $DOCKER compose exec -T api python seed.py
fi

if [ -n "$DOMAIN" ]; then
  echo "==> [5/5] Configuring Caddy automatic HTTPS for https://${DOMAIN} ..."
  if ! command -v caddy >/dev/null 2>&1; then
    sudo apt-get update -y
    sudo apt-get install -y debian-keyring debian-archive-keyring apt-transport-https curl
    sudo apt-get install -y caddy
  fi
  sudo tee /etc/caddy/Caddyfile >/dev/null <<EOF
${DOMAIN} {
  reverse_proxy localhost:8080
}
EOF
  sudo systemctl enable caddy
  sudo systemctl reload caddy || sudo systemctl restart caddy
  echo ""
  echo "=================================================================="
  echo "Eventora is LIVE at: https://${DOMAIN}"
  echo "Admin Google login:  eastwest1822@gmail.com"
  echo "=================================================================="
else
  echo "==> [5/5] Containers updated and running on port 8080 (Web) and 4000 (API)."
fi
