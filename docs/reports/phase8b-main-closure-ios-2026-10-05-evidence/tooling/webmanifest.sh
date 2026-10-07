#!/bin/zsh
# Web bundle manifest (round 3 definition): sha256 over the LC_ALL=C-sorted lines "<sha256>  <path relative to public/>".
cd "$1/public" || exit 1
n=$(find . -type f | wc -l | tr -d ' ')
h=$(find . -type f | sed 's#^\./##' | LC_ALL=C sort | while IFS= read -r f; do printf '%s  %s\n' "$(shasum -a 256 "$f" | cut -d' ' -f1)" "$f"; done | shasum -a 256 | cut -d' ' -f1)
echo "$n $h"
