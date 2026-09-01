#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=scripts/standby/lib/common.sh
source "$SCRIPT_DIR/lib/common.sh"
# shellcheck source=scripts/standby/lib/storage.sh
source "$SCRIPT_DIR/lib/storage.sh"

MODE="$(standby_output_mode "${1:-}")"
REPO_ROOT="$(standby_repo_root)"
standby_require_command rclone
standby_require_command node
standby_configure_storage_remote MANAGED managed
standby_configure_storage_remote STANDBY standby

WORK_DIR="$(mktemp -d)"
trap 'rm -rf "$WORK_DIR"' EXIT
RCLONE_CONFIG_FILE="$WORK_DIR/rclone.conf"
: >"$RCLONE_CONFIG_FILE"

if ! rclone --config "$RCLONE_CONFIG_FILE" lsf managed: --dirs-only \
    | sed 's:/$::' | LC_ALL=C sort -u >"$WORK_DIR/managed-buckets.txt"; then
  standby_die "managed Storage bucket inventory failed"
fi
if ! rclone --config "$RCLONE_CONFIG_FILE" lsf standby: --dirs-only \
    | sed 's:/$::' | LC_ALL=C sort -u >"$WORK_DIR/standby-buckets.txt"; then
  standby_die "standby Storage bucket inventory failed"
fi

if [ -n "${STANDBY_STORAGE_BUCKETS:-}" ]; then
  printf '%s\n' "$STANDBY_STORAGE_BUCKETS" | tr ',' '\n' | sed '/^$/d' \
    | LC_ALL=C sort -u >"$WORK_DIR/buckets.txt"
else
  LC_ALL=C sort -u "$WORK_DIR/managed-buckets.txt" "$WORK_DIR/standby-buckets.txt" \
    >"$WORK_DIR/buckets.txt"
fi

while IFS= read -r bucket; do
  [ -n "$bucket" ] || continue
  [[ "$bucket" =~ ^[A-Za-z0-9._-]+$ ]] || standby_die "unsafe bucket name: $bucket"
  if grep -Fxq "$bucket" "$WORK_DIR/managed-buckets.txt"; then
    rclone --config "$RCLONE_CONFIG_FILE" lsjson "managed:$bucket" \
      --recursive --files-only --hash >"$WORK_DIR/managed-$bucket.json"
  else
    printf '[]\n' >"$WORK_DIR/managed-$bucket.json"
  fi
  if grep -Fxq "$bucket" "$WORK_DIR/standby-buckets.txt"; then
    rclone --config "$RCLONE_CONFIG_FILE" lsjson "standby:$bucket" \
      --recursive --files-only --hash >"$WORK_DIR/standby-$bucket.json"
  else
    printf '[]\n' >"$WORK_DIR/standby-$bucket.json"
  fi
done <"$WORK_DIR/buckets.txt"

args=(
  --inventory-dir "$WORK_DIR"
  --buckets-file "$WORK_DIR/buckets.txt"
  --managed-buckets-file "$WORK_DIR/managed-buckets.txt"
  --standby-buckets-file "$WORK_DIR/standby-buckets.txt"
)
[ "$MODE" = json ] && args+=(--json)
node "$REPO_ROOT/tools/standby/compare-storage-inventory.mjs" "${args[@]}"
