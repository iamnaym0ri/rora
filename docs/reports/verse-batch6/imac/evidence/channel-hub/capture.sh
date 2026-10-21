set -eu
E=/Users/josh/Projects/rora-main-b4/docs/reports/verse-batch6/imac/evidence/channel-hub
/Users/josh/.local/share/rora-ios-device/bin/iphone screenshot "$E/$1.png" > "$E/$1-capture.json"
/Users/josh/.cache/rora-ios-tooling/wi "$(cat "$E/geometry.js")" > "$E/$1-geometry.json"
