#!/usr/bin/env bash
# Rora VPS — upload exported Storage binaries through the VPS Storage API.
#
#   infra/vps/restore-storage.sh <bundle-dir>
#
# THE VERSION RULE (brief §8), which is the whole reason this is not a file copy:
#
#   storage.objects.version names the physical file backing a row, and it is
#   state the LOCAL Storage service owns. The database restore has already put
#   the OLD host's version values into storage.objects. Uploading through the API
#   makes THIS host assign its own versions, overwriting them — which is correct.
#   Copying files into the volume instead would leave metadata pointing at
#   objects this host has never written, and every read would 404 while the row
#   insisted the object existed.
#
#   So: restore metadata first (restore-database.sh), then overwrite the bytes
#   through the API, and never reapply an old version snapshot afterwards.
set -euo pipefail

BUNDLE="${1:-}"
[ -f "$BUNDLE/storage/storage-manifest.json" ] || {
  echo "usage: $0 <bundle-dir>   (needs <bundle>/storage/storage-manifest.json)"; exit 2; }

say() { printf '\n\033[1m==> %s\033[0m\n' "$*"; }

say "preflight"
curl -fsS -o /dev/null http://127.0.0.1:8000/storage/v1/bucket \
  -H "apikey: $(grep '^SERVICE_ROLE_KEY=' "${RORA_ENV_FILE:-/opt/rora-data/supabase/.env}" | cut -d= -f2-)" \
  || { echo "Storage API not answering on 127.0.0.1:8000"; exit 1; }
echo "  storage API reachable"

say "uploading"
node "$(dirname "$0")/import-storage.mjs" "$BUNDLE/storage"
