#!/usr/bin/env bash
# PLATFORM-SWEEP release 2.2.2 §3.3: apply ONE migration file (26, 27) from R2.2.2's export (owner grant 2 Nov 2026; 2.2 tools/apply22.sh retargeted).
#   apply222.sh <NN> <expected-sha256>
# Release 2 tools/apply.sh pattern: sha-check against R2.2.2's export, then psql -X -v ON_ERROR_STOP=1 -f <file> exactly
# as written (each of 26 and 27 carries its own BEGIN ISOLATION LEVEL READ COMMITTED; SET LOCAL lock_timeout = '5s'; COMMIT),
# with the postgres:17 client. The connection string goes from the backend .env into the environment only (never argv,
# never printed).
set -euo pipefail
NN="$1"; EXP="$2"; D=/home/iamnaym0ri/rora-ps-release222; SQLD="$D/src/backend-logic/scripts/sql"
case "$NN" in 26|27) ;; *) echo "only 26 or 27"; exit 2;; esac
F=$(cd "$SQLD" && ls PLATFORM_SWEEP_2026-11-01_"${NN}"_*.sql | grep -v rollback)
mkdir -p "$D/apply"; LOG="$D/apply/apply-$NN.log"
GOT=$(sha256sum "$SQLD/$F" | cut -c1-64)
[ "$GOT" = "$EXP" ] || { echo "HASH MISMATCH $F: $GOT" | tee -a "$LOG"; exit 3; }
grep -q "^SET LOCAL lock_timeout = '5s';" "$SQLD/$F" || { echo "no lock_timeout line in $F; refusing" | tee -a "$LOG"; exit 3; }
export DBURL=$(node -e "const t=require('fs').readFileSync('/home/iamnaym0ri/projects/rora/backend-logic/.env','utf8');const m=t.match(/^DATABASE_URL=(.*)$/m);process.stdout.write(m[1].trim().replace(/^['\"]|['\"]$/g,''))")
{ echo "### $(date -u +%FT%T.%3NZ) apply $F sha256 $GOT"; echo "\$ psql -X -v ON_ERROR_STOP=1 -f /sql/$F   (postgres:17, --network host)"; } | tee -a "$LOG"
set +e
docker run --rm --network host -e DBURL -v "$SQLD:/sql:ro" postgres:17 sh -c "psql \"\$DBURL\" -X -v ON_ERROR_STOP=1 -f /sql/$F" 2>&1 | tee -a "$LOG"
RC=${PIPESTATUS[0]}
echo "### $(date -u +%FT%T.%3NZ) exit=$RC" | tee -a "$LOG"
exit $RC
