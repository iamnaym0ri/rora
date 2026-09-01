#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=scripts/standby/lib/common.sh
source "$SCRIPT_DIR/lib/common.sh"

MODE="$(standby_output_mode "${1:-}")"
REPO_ROOT="$(standby_repo_root)"
PUBLICATION_NAME="${STANDBY_PUBLICATION_NAME:-rora_app_publication}"
SLOT_NAME="${STANDBY_SLOT_NAME:-rora_standby_slot}"
SUBSCRIPTION_NAME="${STANDBY_SUBSCRIPTION_NAME:-rora_standby_subscription}"
standby_validate_identifier STANDBY_PUBLICATION_NAME "$PUBLICATION_NAME"
standby_validate_identifier STANDBY_SLOT_NAME "$SLOT_NAME"
standby_validate_identifier STANDBY_SUBSCRIPTION_NAME "$SUBSCRIPTION_NAME"
standby_require_command node

if [ -z "${MANAGED_PSQL_CONTAINER:-}" ] \
    && { [[ "${MANAGED_PGHOST:-}" =~ (^|\.)pooler\.supabase\.com$ ]] \
      || [ "${MANAGED_PGPORT:-5432}" = 6543 ]; }; then
  [ "$MODE" = json ] \
    && printf '{"status":"BLOCKED","reason":"managed status requires a direct non-pooler PostgreSQL endpoint"}\n' \
    || printf 'Database standby: BLOCKED — managed status requires a direct non-pooler PostgreSQL endpoint.\n' >&2
  exit 2
fi

WORK_DIR="$(mktemp -d)"
trap 'rm -rf "$WORK_DIR"' EXIT

if ! standby_psql MANAGED -qAt -v publication_name="$PUBLICATION_NAME" -v slot_name="$SLOT_NAME" \
    -f "$REPO_ROOT/infra/standby/sql/status-primary.sql" >"$WORK_DIR/primary.json" \
    2>"$WORK_DIR/primary.error"; then
  [ "$MODE" = json ] \
    && printf '{"status":"BLOCKED","reason":"managed replication status query failed"}\n' \
    || printf 'Database standby: BLOCKED — managed replication status query failed.\n' >&2
  exit 2
fi

if ! standby_psql STANDBY -qAt -v subscription_name="$SUBSCRIPTION_NAME" \
    -f "$REPO_ROOT/infra/standby/sql/status-standby.sql" >"$WORK_DIR/standby.json" \
    2>"$WORK_DIR/standby.error"; then
  [ "$MODE" = json ] \
    && printf '{"status":"BLOCKED","reason":"standby replication status query failed"}\n' \
    || printf 'Database standby: BLOCKED — standby replication status query failed.\n' >&2
  exit 2
fi

node "$REPO_ROOT/tools/standby/render-db-status.mjs" \
  "$WORK_DIR/primary.json" "$WORK_DIR/standby.json" "$MODE"
