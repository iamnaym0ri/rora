#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=scripts/standby/lib/common.sh
source "$SCRIPT_DIR/lib/common.sh"

MODE="$(standby_output_mode "${1:-}")"
REPO_ROOT="$(standby_repo_root)"
FINGERPRINT_SQL="$REPO_ROOT/infra/standby/sql/schema-fingerprint.sql"
SCHEMAS="${STANDBY_SCHEMA_INCLUDE:-public}"
standby_validate_schema_csv "$SCHEMAS"

WORK_DIR="$(mktemp -d)"
trap 'rm -rf "$WORK_DIR"' EXIT

if ! standby_psql MANAGED -qAt -v schema_csv="$SCHEMAS" -f "$FINGERPRINT_SQL" \
    >"$WORK_DIR/managed.raw" 2>"$WORK_DIR/managed.error"; then
  [ "$MODE" = json ] \
    && printf '{"status":"BLOCKED","reason":"managed schema query failed","schemas":"%s"}\n' "$SCHEMAS" \
    || printf 'Schema drift: BLOCKED — managed schema query failed.\n' >&2
  exit 2
fi

if ! standby_psql STANDBY -qAt -v schema_csv="$SCHEMAS" -f "$FINGERPRINT_SQL" \
    >"$WORK_DIR/standby.raw" 2>"$WORK_DIR/standby.error"; then
  [ "$MODE" = json ] \
    && printf '{"status":"BLOCKED","reason":"standby schema query failed","schemas":"%s"}\n' "$SCHEMAS" \
    || printf 'Schema drift: BLOCKED — standby schema query failed.\n' >&2
  exit 2
fi

LC_ALL=C sort "$WORK_DIR/managed.raw" >"$WORK_DIR/managed.txt"
LC_ALL=C sort "$WORK_DIR/standby.raw" >"$WORK_DIR/standby.txt"

managed_count="$(wc -l <"$WORK_DIR/managed.txt" | tr -d ' ')"
standby_count="$(wc -l <"$WORK_DIR/standby.txt" | tr -d ' ')"

if diff -u "$WORK_DIR/managed.txt" "$WORK_DIR/standby.txt" >"$WORK_DIR/drift.diff"; then
  if [ "$MODE" = json ]; then
    printf '{"status":"GREEN","schemas":"%s","managedObjects":%s,"standbyObjects":%s,"differences":0}\n' \
      "$SCHEMAS" "$managed_count" "$standby_count"
  else
    printf 'Schema drift: GREEN — %s canonical objects match across schemas [%s].\n' \
      "$managed_count" "$SCHEMAS"
  fi
  exit 0
fi

difference_count="$(grep -Ec '^[+-]' "$WORK_DIR/drift.diff" || true)"
difference_count="$((difference_count >= 2 ? difference_count - 2 : difference_count))"
if [ "$MODE" = json ]; then
  printf '{"status":"DRIFT","schemas":"%s","managedObjects":%s,"standbyObjects":%s,"differences":%s}\n' \
    "$SCHEMAS" "$managed_count" "$standby_count" "$difference_count"
else
  printf 'Schema drift: DRIFT — %s differing fingerprint line(s) across schemas [%s].\n' \
    "$difference_count" "$SCHEMAS"
  sed -n '1,200p' "$WORK_DIR/drift.diff"
fi
exit 1
