#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=scripts/standby/lib/common.sh
source "$SCRIPT_DIR/lib/common.sh"

MODE="$(standby_output_mode "${1:-}")"
standby_require_command node

WORK_FILE="$(mktemp)"
trap 'rm -f "$WORK_FILE"' EXIT
"$SCRIPT_DIR/storage-sync-dryrun.sh" --json >"$WORK_FILE"

if [ "$MODE" = json ]; then
  cat "$WORK_FILE"
else
  node - "$WORK_FILE" <<'NODE'
const fs = require('node:fs');
const result = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
console.log(`Storage standby verification: ${result.status}`);
console.log(`  copy_candidates=${result.totals.copyCandidates} delete_candidates=${result.totals.deleteCandidates}`);
console.log(`  size_mismatches=${result.totals.sizeMismatches} hash_mismatches=${result.totals.hashMismatches}`);
console.log('  local-only objects are retained by policy; no deletes were performed');
NODE
fi

status="$(node - "$WORK_FILE" <<'NODE'
const fs = require('node:fs');
process.stdout.write(JSON.parse(fs.readFileSync(process.argv[2], 'utf8')).status);
NODE
)"
[ "$status" != SYNC_NEEDED ]
