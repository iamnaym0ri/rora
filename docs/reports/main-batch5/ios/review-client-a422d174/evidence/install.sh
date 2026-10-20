set -e
I=/Users/josh/.local/share/rora-ios-device/bin/iphone
W=/Users/josh/.cache/rora-ios-tooling/wi
E=.b5-builds/client-a422d174-evidence
$I screenshot "$E/install-ready.png" > "$E/install-ready-capture.json"
$I source --out "$E/install-ready-tree.json" >/dev/null
$I app-state > "$E/install-safe-state.json"
xcrun devicectl device install app --device 2DC98319-C439-5E32-8993-AB992FE43FB9 .b5-builds/client-a422d174/rora-frontend/ios/DerivedData/Build/Products/Debug-iphoneos/App.app --json-output "$E/install.json" > "$E/install.log"
$I activate > "$E/activate.json"
$I screenshot "$E/installed.png" > "$E/installed-capture.json"
$W "$(cat "$E/preservation.js")" > "$E/after-preservation.json"
$W "$(cat "$E/assets.js")" > "$E/after-assets.json"
