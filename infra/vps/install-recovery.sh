#!/usr/bin/env bash
# Install (or refresh) the encrypted recovery job on the data VPS.
#
#   sudo ./install-recovery.sh            # copies script + units, keeps config
#
# Idempotent. Never enables the timer, never writes the private key, never
# touches /etc/rora-recovery/config.json if it already exists: those three are
# the approval-gated steps in the release checks. After running this, the
# job is exactly what the repository says it is.
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
[ "$(id -u)" -eq 0 ] || { echo "run as root" >&2; exit 1; }
install -d -m 0700 /etc/rora-recovery /var/lib/rora-recovery
install -d -m 0755 /opt/rora-recovery
install -m 0755 "$HERE/recovery-backup.py" /opt/rora-recovery/recovery-backup.py
install -m 0644 "$HERE/recovery-backup.config.example.json" /opt/rora-recovery/recovery-backup.config.example.json
install -m 0644 "$HERE/rora-recovery.service" /etc/systemd/system/rora-recovery.service
install -m 0644 "$HERE/rora-recovery.timer" /etc/systemd/system/rora-recovery.timer
[ -f /etc/rora-recovery/config.json ] || install -m 0600 "$HERE/recovery-backup.config.example.json" /etc/rora-recovery/config.json
systemctl daemon-reload
systemd-analyze verify /etc/systemd/system/rora-recovery.service /etc/systemd/system/rora-recovery.timer 2>&1 | grep -v "^$" || true
python3 -m py_compile /opt/rora-recovery/recovery-backup.py
# The off-host copy (config "offhost", PLATFORM-SWEEP PS-OPS-INFRA-036) runs rclone; installing it is a
# release step, never automatic here.
command -v rclone >/dev/null 2>&1 || echo "note: rclone is not installed; a configured off-host copy will fail (review: offhost_copy_failed)"
echo "installed: $(sha256sum /opt/rora-recovery/recovery-backup.py | cut -c1-16)  timer: $(systemctl is-enabled rora-recovery.timer 2>/dev/null || echo disabled)"
