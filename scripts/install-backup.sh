#!/usr/bin/env bash
# One-time: schedule the nightly backup (02:15 server time) in root's crontab. Run with sudo on the VM.
set -euo pipefail
REPO_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
chmod +x "$REPO_DIR/scripts/backup-db.sh"
line="15 2 * * * REPO_DIR=$REPO_DIR $REPO_DIR/scripts/backup-db.sh >> /var/log/eventora-backup.log 2>&1"
( crontab -l 2>/dev/null | grep -v 'backup-db.sh' ; echo "$line" ) | crontab -
echo "installed: $line"
