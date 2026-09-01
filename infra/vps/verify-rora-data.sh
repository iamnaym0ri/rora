#!/usr/bin/env bash
# Rora VPS — verify a restored data host against the source baseline.
#
#   infra/vps/verify-rora-data.sh <bundle-dir>
#
# Compares live state to the counts captured on the source host. The brief
# requires ZERO unexplained differences, so this prints every difference it finds
# rather than a summary verdict alone.
set -euo pipefail

BUNDLE="${1:-}"
[ -d "$BUNDLE" ] || { echo "usage: $0 <bundle-dir>"; exit 2; }
BASE=$(ls -1 "$BUNDLE"/database/row-counts-*.csv 2>/dev/null | tail -1)
[ -f "$BASE" ] || { echo "no row-counts baseline in $BUNDLE/database"; exit 1; }

fail=0
say() { printf '\n\033[1m==> %s\033[0m\n' "$*"; }
psql_() { docker exec -i supabase-db psql -U supabase_admin -d postgres -At "$@"; }

say "row counts vs the source baseline"
psql_ -F',' -c "
select format('%s,%s,%s', n.nspname, c.relname,
  (xpath('/row/c/text()', query_to_xml(format('select count(*) as c from %I.%I', n.nspname, c.relname), false, true, '')))[1]::text::bigint)
from pg_class c join pg_namespace n on n.oid = c.relnamespace
where c.relkind='r' and n.nspname in ('public','storage','auth') order by 1" \
  | sort > /tmp/rora-now.csv
# Strip the header by CONTENT, not by position. The baseline is produced by a
# UNION ALL with ORDER BY, so the literal header line sorts under "s" and lands
# in the MIDDLE of the file — `tail -n +2` silently discarded a real data row
# (auth.audit_log_entries) and then reported it as a difference.
grep -v '^schema,table,rows$' "$BASE" | sort > /tmp/rora-base.csv
if diff -q /tmp/rora-base.csv /tmp/rora-now.csv >/dev/null; then
  echo "  identical across $(wc -l < /tmp/rora-base.csv) tables"
else
  echo "  DIFFERENCES:"; diff /tmp/rora-base.csv /tmp/rora-now.csv | head -40 | sed 's/^/    /'
  fail=$((fail+1))
fi

say "storage: metadata vs actual bytes"
# A metadata row alone does not prove a binary exists (brief §21). Every object
# is fetched and its length compared to what the row claims.
node "$(dirname "$0")/verify-storage.mjs" "$BUNDLE/storage" || fail=$((fail+1))

say "listener posture"
ss -ltn | awk 'NR==1 || /:(8000|5432|6543)\s/' | sed 's/^/  /'
if ss -ltn | grep -qE '(0\.0\.0\.0|\[::\]):(8000|5432|6543)\b'; then
  echo "  FAIL: a data port is on a wildcard address"; fail=$((fail+1))
fi
if ss -ltn | grep -qE ':5432\b'; then
  echo "  FAIL: :5432 is published on the host"; fail=$((fail+1))
fi

say "tailscale"
tailscale status --json | jq -r '"  backend: \(.BackendState)  addrs: \(.Self.TailscaleIPs|join(", "))  tags: \(.Self.Tags // ["<none>"]|join(","))"'
tailscale serve status 2>&1 | sed 's/^/  serve: /' | head -5
tailscale funnel status 2>&1 | sed 's/^/  funnel: /' | head -3

echo
[ "$fail" -eq 0 ] && echo "VERIFY: OK" || echo "VERIFY: $fail problem(s)"
exit "$fail"
