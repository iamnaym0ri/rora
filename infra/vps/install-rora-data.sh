#!/usr/bin/env bash
# Rora VPS — join the Tailnet as a CANDIDATE node and lay out the workspace.
#
#   infra/vps/install-rora-data.sh <path-to-authkey-file> [hostname]
#
# The auth key is read from a FILE, never from argv. A key on a command line is
# visible in `ps`, in shell history, and in any process listing — and this
# program has already lost two Tailscale keys to tooling that echoed them.
set -euo pipefail

KEYFILE="${1:-}"
HOSTNAME_WANTED="${2:-rora-data-vps}"
[ -n "$KEYFILE" ] && [ -f "$KEYFILE" ] || { echo "usage: $0 <authkey-file> [hostname]"; exit 2; }
[ "$(stat -c %a "$KEYFILE")" = "600" ] || { echo "refusing: $KEYFILE must be mode 0600"; exit 1; }

say() { printf '\n\033[1m==> %s\033[0m\n' "$*"; }

say "joining the tailnet as $HOSTNAME_WANTED"
# --advertise-tags marks this a CANDIDATE. It must not carry tag:rora-data-host
# until promotion, or the production bridges could reach a half-restored node.
sudo tailscale up \
  --auth-key="file:$KEYFILE" \
  --hostname="$HOSTNAME_WANTED" \
  --advertise-tags=tag:rora-data-candidate \
  --ssh
tailscale status | head -3 | sed 's/^/  /'
echo "  tailnet IPv4: $(tailscale ip -4)"

say "workspace layout"
install -d -m 0755 "$HOME/projects"
install -d -m 0700 "$HOME/vps-migration-bundle"
echo "  $HOME/projects        (rora, rora-infra restored here)"
echo "  $HOME/vps-migration-bundle (transfer target)"

say "operator grant reminder"
# `tailscale serve` needs root or a one-time operator grant. Doing it now means
# the Serve unit can be enabled at install time rather than failing on first boot.
sudo tailscale set --operator="$USER"
echo "  operator set to $USER — 'tailscale serve' now works without sudo"

say "done"
echo "  Next: transfer the bundle, verify SHA256SUMS.txt, then restore-database.sh"
