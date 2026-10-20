set -e
I=/Users/josh/.local/share/rora-ios-device/bin/iphone
W=/Users/josh/.cache/rora-ios-tooling/wi
E=.b5-builds/client-3c540600-evidence
$I app-state > "$E/preinstall-app-state.json"
$I screenshot "$E/preinstall.png" > "$E/preinstall-capture.json"
$W "$(cat "$E/preservation.js")" > "$E/preinstall-preservation.json"
$W "$(cat docs/reports/main-batch5/ios/release-c61133d3/evidence/start-assets.js)" > "$E/before-assets-start.json"
