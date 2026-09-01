#!/usr/bin/env bash
set -uo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=scripts/standby/lib/common.sh
source "$SCRIPT_DIR/lib/common.sh"

MODE="$(standby_output_mode "${1:-}")"
REPO_ROOT="$(standby_repo_root)"
standby_require_command node

WORK_DIR="$(mktemp -d)"
trap 'rm -rf "$WORK_DIR"' EXIT

"$SCRIPT_DIR/status-db.sh" --json >"$WORK_DIR/db.json" 2>"$WORK_DIR/db.error"
db_exit=$?
"$SCRIPT_DIR/status-storage.sh" --json >"$WORK_DIR/storage.json" 2>"$WORK_DIR/storage.error"
storage_exit=$?
"$SCRIPT_DIR/status-schema.sh" --json >"$WORK_DIR/schema.json" 2>"$WORK_DIR/schema.error"
schema_exit=$?
"$SCRIPT_DIR/check-replication-manifest.sh" --json >"$WORK_DIR/manifest.json" 2>"$WORK_DIR/manifest.error"
manifest_exit=$?

node "$REPO_ROOT/tools/standby/aggregate-status.mjs" "$MODE" \
  "$WORK_DIR/db.json" "$db_exit" \
  "$WORK_DIR/storage.json" "$storage_exit" \
  "$WORK_DIR/schema.json" "$schema_exit" \
  "$WORK_DIR/manifest.json" "$manifest_exit"
