#!/usr/bin/env bash
# A fresh authority snapshot and private quarantined destination are mandatory.
set -euo pipefail
exec node "$(dirname "$0")/import-storage.mjs" "$@"
