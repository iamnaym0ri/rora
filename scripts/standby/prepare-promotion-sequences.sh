#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=scripts/standby/lib/common.sh
source "$SCRIPT_DIR/lib/common.sh"

MODE="${1:---dry-run}"
case "$MODE" in
  --dry-run|--apply) ;;
  *) standby_die "usage: $0 [--dry-run|--apply]" ;;
esac

REPO_ROOT="$(standby_repo_root)"
SCHEMAS="${STANDBY_SCHEMA_INCLUDE:-public}"
standby_validate_schema_csv "$SCHEMAS"

WORK_DIR="$(mktemp -d)"
trap 'rm -rf "$WORK_DIR"' EXIT
GENERATED_SQL="$WORK_DIR/promotion-sequences.sql"

standby_psql MANAGED -qAt -v schema_csv="$SCHEMAS" \
  -f "$REPO_ROOT/infra/standby/sql/promotion-sequence-sync.sql" >"$GENERATED_SQL"

if grep -Evq '^(SELECT setval\(|[[:space:]]*$)' "$GENERATED_SQL"; then
  standby_die "managed sequence generator emitted an unexpected statement"
fi

statement_count="$(grep -c '^SELECT setval(' "$GENERATED_SQL" || true)"
if [ "$MODE" = --dry-run ]; then
  printf 'Promotion sequence plan: %s statement(s) generated for schemas [%s].\n' \
    "$statement_count" "$SCHEMAS"
  sed -n '1,200p' "$GENERATED_SQL"
  exit 0
fi

[ "${STANDBY_PROMOTION_APPROVED:-}" = YES ] \
  || standby_die "--apply requires STANDBY_PROMOTION_APPROVED=YES"

{
  printf 'BEGIN;\n'
  cat "$GENERATED_SQL"
  printf 'COMMIT;\n'
} | standby_psql STANDBY -f - >/dev/null

printf 'Promotion sequence sync applied: %s sequence(s).\n' "$statement_count"
