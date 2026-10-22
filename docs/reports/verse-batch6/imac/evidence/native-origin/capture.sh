#!/bin/zsh
# Run under iphone hold. Native screenshot and read-only DOM geometry.
set -eu
E=/Users/josh/Projects/rora-main-b4/docs/reports/verse-batch6/imac/evidence/native-origin
/Users/josh/.local/share/rora-ios-device/bin/iphone screenshot "$E/$1.png" > "$E/$1-capture.json"
/Users/josh/.cache/rora-ios-tooling/wi "$(cat "$E/geometry.js")" > "$E/$1-geometry.json"
