#!/usr/bin/env bash
# Nightly database backup. Runs on the VM (installed in root's crontab by scripts/install-backup.sh).
#   - writes a compressed, consistent pg_dump to $BACKUP_DIR (default /var/backups/eventora)
#   - keeps the newest $KEEP files (default 14), deletes older ones
#   - verifies the dump is readable before keeping it
# Restore:  gunzip -c eventora-YYYYMMDD-HHMM.sql.gz | docker compose exec -T db psql -U eventora -d eventora
set -euo pipefail
REPO_DIR="${REPO_DIR:-$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)}"
BACKUP_DIR="${BACKUP_DIR:-/var/backups/eventora}"
KEEP="${KEEP:-14}"
mkdir -p "$BACKUP_DIR"
chmod 700 "$BACKUP_DIR"
cd "$REPO_DIR"
out="$BACKUP_DIR/eventora-$(date +%Y%m%d-%H%M).sql.gz"
tmp="$out.partial"
docker compose exec -T db pg_dump -U eventora -d eventora --no-owner --clean --if-exists | gzip -9 > "$tmp"
gzip -t "$tmp"                      # corrupt or truncated archive -> fail loudly
[ "$(stat -c %s "$tmp")" -gt 2000 ] # an empty database dump is a bug, not a backup
mv "$tmp" "$out"
chmod 600 "$out"
ls -1t "$BACKUP_DIR"/eventora-*.sql.gz | tail -n +$((KEEP + 1)) | xargs -r rm -f
echo "backup ok: $out ($(du -h "$out" | cut -f1)); keeping $(ls -1 "$BACKUP_DIR"/eventora-*.sql.gz | wc -l)"
