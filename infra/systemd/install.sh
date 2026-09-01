#!/usr/bin/env bash
# Install the Rora private data plane boot units. Requires root.
#
#   sudo infra/systemd/install.sh            # install + enable, do not start
#   sudo infra/systemd/install.sh --start    # also start now
#   sudo infra/systemd/install.sh --uninstall
#
# rora-tailscale-serve is installed but NOT enabled unless the Tailscale
# operator grant exists, because a unit that fails on every boot trains people
# to ignore failed units.
set -euo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
UNITS=(rora-tailscale-address.service rora-data-plane.service rora-tailscale-serve.service)
DEST=/etc/systemd/system

[ "$(id -u)" -eq 0 ] || { echo "must run as root"; exit 1; }

if [ "${1:-}" = "--uninstall" ]; then
  for u in "${UNITS[@]}"; do
    systemctl disable --now "$u" 2>/dev/null || true
    rm -f "$DEST/$u"
    echo "  removed $u"
  done
  systemctl daemon-reload
  exit 0
fi

for u in "${UNITS[@]}"; do
  install -m 0644 "$HERE/$u" "$DEST/$u"
  echo "  installed $u"
done
systemctl daemon-reload

systemctl enable rora-tailscale-address.service rora-data-plane.service
echo "  enabled rora-tailscale-address, rora-data-plane"

if tailscale serve status >/dev/null 2>&1; then
  systemctl enable rora-tailscale-serve.service
  echo "  enabled rora-tailscale-serve (operator grant present)"
else
  echo "  NOT enabling rora-tailscale-serve — no Tailscale operator grant yet."
  echo "  After 'tailscale set --operator=<user>':  systemctl enable --now rora-tailscale-serve"
fi

# sshd is how the operator reaches this host when everything else is broken, and
# it was found disabled at boot. Enabling it is part of making the host
# recoverable, not a convenience.
if ! systemctl is-enabled ssh.service >/dev/null 2>&1; then
  systemctl enable ssh.service
  echo "  enabled ssh.service (was disabled; operator SSH did not survive reboot)"
fi

if [ "${1:-}" = "--start" ]; then
  systemctl start rora-tailscale-address.service rora-data-plane.service
  systemctl is-enabled rora-tailscale-serve.service >/dev/null 2>&1 && \
    systemctl start rora-tailscale-serve.service || true
  echo "  started"
fi

echo
systemctl --no-pager --plain list-unit-files 'rora-*' 2>/dev/null || true
