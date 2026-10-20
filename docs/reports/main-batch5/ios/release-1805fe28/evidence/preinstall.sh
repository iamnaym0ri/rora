set -eu
I=/Users/josh/.local/share/rora-ios-device/bin/iphone
W=/Users/josh/.cache/rora-ios-tooling/wi
E=.b5-builds/release-1805fe28-evidence
$I app-state > "$E/preinstall-app-state.json"
$I screenshot "$E/preinstall.png" > "$E/preinstall-capture.json"
$I source --out "$E/preinstall-tree.json" > "$E/preinstall-source.json"
$W "$(cat "$E/preservation.js")" > "$E/preinstall-preservation.json"
