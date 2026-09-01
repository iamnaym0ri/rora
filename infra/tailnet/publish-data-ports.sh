#!/usr/bin/env bash
# Publish the Rora data ports to the Tailnet — and only to the Tailnet.
#
# After the Docker bindings are narrowed to loopback, nothing off-host can reach
# :8000 or :6543. This restores exactly the two paths the private data plane
# needs, through Tailscale Serve, which:
#
#   - listens on the node's Tailscale address only, never on eth0 or the LAN;
#   - is still subject to the tailnet ACL, so only tag:rora-backend-egress gets
#     through even though Serve itself does not distinguish callers;
#   - forwards raw TCP, so it carries the PostgreSQL wire protocol as happily as
#     HTTP and needs no certificate.
#
# :5432 is deliberately absent. The session pool has no remote consumer, and a
# path that exists is a path that can be used.
#
# Funnel is never configured. Funnel is the one Tailscale feature that would put
# these ports on the public internet, and this script asserts it stays off.
#
# Requires root, or a one-time `sudo tailscale set --operator=$USER`.
set -euo pipefail

ts() { tailscale "$@"; }

echo "  configuring Serve..."
ts serve --bg --tcp 8000 tcp://127.0.0.1:8000
ts serve --bg --tcp 6543 tcp://127.0.0.1:6543

echo
echo "  tailscale serve status"
ts serve status | sed 's/^/    /'

echo
echo "  tailscale funnel status"
ts funnel status | sed 's/^/    /'

echo
fail=0
status="$(ts serve status 2>&1)"
for p in 8000 6543; do
  if printf '%s' "$status" | grep -q ":$p"; then
    echo "    :$p published                        OK"
  else
    echo "    :$p published                        FAIL"; fail=$((fail+1))
  fi
done
if printf '%s' "$status" | grep -q ":5432"; then
  echo "    :5432 NOT published                   FAIL — session pool is exposed"; fail=$((fail+1))
else
  echo "    :5432 NOT published                   OK"
fi
funnel="$(ts funnel status 2>&1)"
if printf '%s' "$funnel" | grep -qiE '^\s*https://|funnel on'; then
  echo "    funnel disabled                       FAIL — a public path exists"; fail=$((fail+1))
else
  echo "    funnel disabled                       OK"
fi

echo
[ "$fail" -eq 0 ] && echo "  SERVE PUBLICATION: OK" || echo "  SERVE PUBLICATION: $fail problem(s)"
exit "$fail"
