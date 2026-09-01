#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=scripts/standby/lib/common.sh
source "$SCRIPT_DIR/lib/common.sh"
REPO_ROOT="$(standby_repo_root)"
standby_require_command node
exec node "$REPO_ROOT/tools/standby/probe-direct-source.mjs" "$@"
