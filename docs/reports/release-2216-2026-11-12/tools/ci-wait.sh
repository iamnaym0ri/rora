#!/bin/bash
# Poll the CI gate for one commit until every workflow has finished (or 45 minutes pass). Prints the final gate.
SHA=$1; cd /home/iamnaym0ri/rora-release-2216/wt
for i in $(seq 1 45); do
  OUT=$(timeout 60 node infra/release/rel.mjs ci "$SHA" 2>&1)
  if echo "$OUT" | grep -q '"ok":true'; then echo "GREEN at $(date -u +%FT%TZ)"; echo "$OUT"; exit 0; fi
  if echo "$OUT" | grep -qE '"conclusion":"(failure|cancelled|timed_out)"'; then echo "RED at $(date -u +%FT%TZ)"; echo "$OUT"; exit 1; fi
  sleep 60
done
echo "TIMEOUT"; echo "$OUT"; exit 2
