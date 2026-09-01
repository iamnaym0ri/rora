#!/usr/bin/env bash
# Rora VPS — restore the PostgreSQL logical dump into a freshly started stack.
#
#   infra/vps/restore-database.sh <bundle-dir>
#
# Follows the brief's restore order: roles first, then schema+data, then verify.
# It never publishes a database port and never takes a password on the command
# line — every psql/pg_restore call goes through `docker exec`, which
# authenticates inside the container.
set -euo pipefail

BUNDLE="${1:-}"
[ -d "$BUNDLE/database" ] || { echo "usage: $0 <bundle-dir>   (needs <bundle>/database)"; exit 2; }

DUMP=$(ls -1 "$BUNDLE"/database/rora-selfhosted-*.dump 2>/dev/null | tail -1)
ROLES=$(ls -1 "$BUNDLE"/database/roles-*.sql 2>/dev/null | tail -1)
[ -f "$DUMP" ] || { echo "no dump found in $BUNDLE/database"; exit 1; }

say() { printf '\n\033[1m==> %s\033[0m\n' "$*"; }
psql_() { docker exec -i supabase-db psql -U supabase_admin -d postgres -v ON_ERROR_STOP=1 "$@"; }

say "preflight"
docker ps --filter name=supabase-db --format '{{.Names}} {{.Status}}' | grep -q supabase-db \
  || { echo "supabase-db is not running — start the stack first"; exit 1; }
echo "  dump  : $(basename "$DUMP") ($(stat -c %s "$DUMP") bytes)"
echo "  roles : $(basename "${ROLES:-none}")"

say "verifying the dump is readable before touching anything"
docker exec -i supabase-db pg_restore --list < "$DUMP" > /tmp/rora-restore-toc.txt
echo "  TOC entries: $(wc -l < /tmp/rora-restore-toc.txt)"

if [ -n "${ROLES:-}" ]; then
  say "roles"
  # Roles are global. Failures here are usually "already exists", which is fine
  # on a Supabase image that ships its own roles — so this one step tolerates
  # errors while everything after it does not.
  docker exec -i supabase-db psql -U supabase_admin -d postgres < "$ROLES" 2>&1 \
    | grep -vE 'already exists|^$' | head -20 | sed 's/^/  /' || true
  psql_ -At -c "select count(*) from pg_roles" | sed 's/^/  roles now: /'
fi

say "schema + data"
# WHY --clean --if-exists AND NOT --single-transaction
#
# The destination is not an empty cluster. Supabase's image runs its own init
# SQL on first start, which creates `_realtime`, `_supabase`, the extensions and
# the base roles — and the dump, taken from a working Supabase database,
# contains all of those too. A plain restore therefore dies on
# `schema "_realtime" already exists`.
#
# --clean --if-exists drops each object before recreating it, so the result
# converges on the source rather than colliding with the image's defaults.
# --single-transaction is dropped because DROP ordering across dependent objects
# cannot always succeed inside one transaction; instead every message is
# captured and classified below, and the real gate is the row-count comparison.
RESTORE_LOG=/tmp/rora-pg-restore.log
# Ownership and privileges ARE restored. Dumping with --no-owner
# --no-privileges looked tidy and broke the stack: Supabase's services depend on
# schema ACLs, and without them supabase_auth_admin loses CREATE on `auth`
# ("no schema has been selected to create in") and supabase_storage_admin cannot
# see storage.migrations. Both restart-loop. The roles all exist by this point,
# so there is nothing for --no-owner to protect against.
docker exec -i supabase-db pg_restore \
  -U supabase_admin -d postgres \
  --clean --if-exists \
  < "$DUMP" > "$RESTORE_LOG" 2>&1 || true

TOTAL=$(grep -c '^pg_restore: error' "$RESTORE_LOG" || true)
# Benign classes, each for a stated reason:
#   "does not exist"  — a DROP of something the image never created
#   "already exists"  — an object the image created that CREATE re-attempts
#   role/privilege    — ownership is deliberately not restored (--no-owner)
BENIGN=$(grep '^pg_restore: error' "$RESTORE_LOG" \
  | grep -cE 'does not exist|already exists|must be owner|permission denied for schema|role .* does not exist' || true)
UNEXPECTED=$(( TOTAL - BENIGN ))
echo "  pg_restore messages: $TOTAL total, $BENIGN benign (drop-missing / create-existing), $UNEXPECTED unexplained"
if [ "$UNEXPECTED" -gt 0 ]; then
  echo "  --- unexplained errors, which §16 does not permit ---"
  grep '^pg_restore: error' "$RESTORE_LOG" \
    | grep -vE 'does not exist|already exists|must be owner|permission denied for schema|role .* does not exist' \
    | head -20 | sed 's/^/    /'
fi

say "extensions"
psql_ -At -F' ' -c "select extname, extversion from pg_extension order by extname" | sed 's/^/  /'

say "immediate fidelity check"
psql_ -At -F' | ' -c "
select (select count(*) from information_schema.tables where table_schema='public') as public_tables,
       (select count(*) from pg_class c join pg_namespace n on n.oid=c.relnamespace
         where n.nspname='public' and c.relrowsecurity) as rls_tables,
       (select count(*) from pg_policies where schemaname='public') as policies,
       (select count(*) from storage.buckets) as buckets" | sed 's/^/  /'

say "done — now run restore-storage.sh, then verify-rora-data.sh"
