#!/usr/bin/env bash
# Nightly database backup. Runs on the VM (installed in root's crontab by scripts/install-backup.sh).
#   - writes a compressed, consistent pg_dump to $BACKUP_DIR (default /var/backups/eventora)
#   - keeps the newest $KEEP files (default 14), deletes older ones
#   - verifies the dump is readable before keeping it
#   - if /etc/eventora-backup.conf exists, also encrypts the dump (GPG, public key only on this machine) and uploads it
#     to Azure Blob Storage. Config file (root-only, mode 600):
#         BACKUP_SAS_URL="https://<account>.blob.core.windows.net/<container>?<sas-token>"   (needs Create + Write)
#         BACKUP_GPG_RECIPIENT="Eventora Backup"                                             (key in /root/.gnupg-backup)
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

# ---- off-site copy ------------------------------------------------------------------------------------------
CONF="${BACKUP_CONF:-/etc/eventora-backup.conf}"
if [ -f "$CONF" ]; then
  # shellcheck disable=SC1090
  . "$CONF"
  : "${BACKUP_SAS_URL:?BACKUP_SAS_URL missing in $CONF}" "${BACKUP_GPG_RECIPIENT:?BACKUP_GPG_RECIPIENT missing in $CONF}"
  enc="$out.gpg"
  GNUPGHOME="${BACKUP_GNUPGHOME:-/root/.gnupg-backup}" gpg --batch --yes --trust-model always     --recipient "$BACKUP_GPG_RECIPIENT" --output "$enc" --encrypt "$out"
  base="${BACKUP_SAS_URL%%\?*}"; sas="${BACKUP_SAS_URL#*\?}"
  code=$(curl -sS -o /tmp/backup-upload.log -w '%{http_code}' -X PUT -H 'x-ms-blob-type: BlockBlob'     -H 'x-ms-version: 2022-11-02' --data-binary "@$enc" "$base/$(basename "$enc")?$sas" || true)
  rm -f "$enc"
  if [ "$code" != "201" ]; then
    echo "OFF-SITE UPLOAD FAILED (HTTP $code); the local backup is kept: $(head -c 300 /tmp/backup-upload.log)" >&2
    exit 1
  fi
  echo "off-site copy uploaded: $(basename "$enc")"
fi
