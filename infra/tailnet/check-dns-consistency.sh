#!/usr/bin/env bash
# Rora private-name drift guard.
#
# data.rorasocial.com's address is written down in three places that can drift
# apart independently: the authoritative zone file, the Tailscale split-DNS
# route, and the data host's actual Tailscale IPv4. If any two disagree, the
# name resolves somewhere real and wrong — which is worse than not resolving at
# all, because it fails silently.
#
# This asserts all three agree, and that the name has no public record.
# Exit 0 = consistent. Any other exit = do not ship.
#
#   infra/tailnet/check-dns-consistency.sh
#
# Needs API_ACCESS_TOKEN_TAILSCALE in backend-logic/.env for the split-DNS check;
# skips that one check (loudly) without it.
set -uo pipefail

REPO="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
ZONE="$REPO/infra/private-dns/db.data.rorasocial.com"
PROBE="$REPO/infra/private-dns/dnsprobe.py"
NAME="data.rorasocial.com"
fail=0

say() { printf '  %-46s %s\n' "$1" "$2"; }
bad() { fail=$((fail + 1)); say "$1" "FAIL — $2"; }

# 1. The zone file's A record.
zone_ip="$(awk '/^@[[:space:]]+IN[[:space:]]+A/ {print $4}' "$ZONE")"
[ -n "$zone_ip" ] || bad "zone file has an A record" "no @ IN A line in $ZONE"

# 2. The data host's live Tailscale IPv4.
live_ip="$(tailscale ip -4 2>/dev/null | head -1)"
if [ -z "$live_ip" ]; then
  bad "tailscale ip -4" "tailscale is not reporting an address"
elif [ "$zone_ip" != "$live_ip" ]; then
  bad "zone A == host tailnet IPv4" "zone=$zone_ip host=$live_ip"
else
  say "zone A == host tailnet IPv4" "OK ($live_ip)"
fi

# 3. The split-DNS route registered with the tailnet.
TS="$(grep -E '^API_ACCESS_TOKEN_TAILSCALE=' "$REPO/backend-logic/.env" 2>/dev/null | cut -d= -f2- | tr -d '\r\n')"
if [ -z "$TS" ]; then
  say "split-DNS route" "SKIPPED — no API token available"
else
  route_ip="$(curl -sS --max-time 45 -H "Authorization: Bearer $TS" \
      "https://api.tailscale.com/api/v2/tailnet/-/dns/split-dns" \
    | python3 -c "import json,sys; print((json.load(sys.stdin).get('$NAME') or [''])[0])" 2>/dev/null)"
  if [ "$route_ip" != "$zone_ip" ]; then
    bad "split-DNS route == zone A" "route=${route_ip:-<none>} zone=$zone_ip"
  else
    say "split-DNS route == zone A" "OK ($route_ip)"
  fi
fi

# 4. The resolver actually answers with that address.
if answer="$(python3 "$PROBE" "$zone_ip" "$NAME" --type A --timeout 5 2>/dev/null)"; then
  if printf '%s' "$answer" | grep -q "'$zone_ip'"; then
    say "resolver answers with the zone address" "OK"
  else
    bad "resolver answers with the zone address" "$answer"
  fi
else
  bad "resolver answers" "no NOERROR answer from $zone_ip"
fi

# 5. And the public internet still knows nothing.
pub=0
for r in 1.1.1.1 8.8.8.8; do
  for t in A AAAA CNAME; do
    if python3 "$PROBE" "$r" "$NAME" --type "$t" --timeout 8 --quiet >/dev/null 2>&1; then
      pub=$((pub + 1))
    fi
  done
done
if [ "$pub" -ne 0 ]; then
  bad "no public DNS record" "$pub public resolver answer(s) — the private name has LEAKED"
else
  say "no public DNS record" "OK (6 negative lookups)"
fi

echo
if [ "$fail" -eq 0 ]; then
  echo "  DNS CONSISTENCY: OK"
else
  echo "  DNS CONSISTENCY: $fail problem(s)"
fi
exit "$fail"
