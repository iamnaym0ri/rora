#!/usr/bin/env bash
# Install (or refresh) the uptime checker on the data VPS (2.2.19z).
#
#   sudo ./install-uptime.sh            # copies script + units, keeps the secrets file, enables the timer
#
# Idempotent. Never writes /etc/rora-uptime/alert.env (RESEND_API_KEY, EMAIL_FROM_ADDRESS, ALERT_TO,
# PRIV_PORTAL_TOKEN): it is filled from the API's own values, root 0600, without printing them. Without it the
# checker still records the API, the web app and the website, and sends no email.
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
[ "$(id -u)" -eq 0 ] || { echo "run as root" >&2; exit 1; }
install -d -m 0700 /etc/rora-uptime
install -d -m 0755 /opt/rora-uptime
install -m 0755 "$HERE/uptime-check.py" /opt/rora-uptime/uptime-check.py
install -m 0644 "$HERE/rora-uptime.service" /etc/systemd/system/rora-uptime.service
install -m 0644 "$HERE/rora-uptime.timer" /etc/systemd/system/rora-uptime.timer
python3 -m py_compile /opt/rora-uptime/uptime-check.py
systemctl daemon-reload
systemd-analyze verify /etc/systemd/system/rora-uptime.service /etc/systemd/system/rora-uptime.timer 2>&1 | grep -v "^$" || true
[ -f /etc/rora-uptime/alert.env ] && chmod 0600 /etc/rora-uptime/alert.env || echo "note: /etc/rora-uptime/alert.env is missing: no email, no admin portal check"
systemctl enable --now rora-uptime.timer
echo "installed: $(sha256sum /opt/rora-uptime/uptime-check.py | cut -c1-16)  timer: $(systemctl is-enabled rora-uptime.timer)  secrets: $(stat -c '%U %a' /etc/rora-uptime/alert.env 2>/dev/null || echo missing)"
