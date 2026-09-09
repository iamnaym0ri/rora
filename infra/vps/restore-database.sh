#!/usr/bin/env bash
# The former overwrite-in-place restore tolerated ownership/ACL failures and
# could resurrect removed data. Use the explicit quarantine importer instead.
set -euo pipefail
ROOT_DIR="$(cd "$(dirname "$0")/../.." && pwd)"
exec node "$ROOT_DIR/backend-logic/scripts/restoreQuarantine.mjs" "$@"
