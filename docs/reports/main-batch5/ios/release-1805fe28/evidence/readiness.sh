set -eu
I=/Users/josh/.local/share/rora-ios-device/bin/iphone
E=.b5-builds/release-1805fe28-evidence
$I app-state > "$E/readiness-app-state.json"
$I screenshot "$E/readiness.png" > "$E/readiness-capture.json"
$I source --out "$E/readiness-tree.json" > "$E/readiness-source.json"
xcrun devicectl device info details --device 2DC98319-C439-5E32-8993-AB992FE43FB9 --json-output "$E/readiness-device.json" > "$E/readiness-device.log"
