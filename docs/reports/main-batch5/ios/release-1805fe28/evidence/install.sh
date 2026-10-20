set -e
I=/Users/josh/.local/share/rora-ios-device/bin/iphone
W=/Users/josh/.cache/rora-ios-tooling/wi
E=.b5-builds/release-1805fe28-evidence
$I app-state > "$E/install-safe-state.json"
xcrun devicectl device install app --device 2DC98319-C439-5E32-8993-AB992FE43FB9 .b5-builds/release-1805fe28/rora-frontend/ios/DerivedData/Build/Products/Debug-iphoneos/App.app --json-output "$E/install.json" > "$E/install.log"
$I activate > "$E/activate.json"
$I screenshot "$E/installed.png" > "$E/installed-capture.json"
$W "$(cat "$E/preservation.js")" > "$E/after-preservation.json"
$W "$(cat "$E/assets.js")" > "$E/after-assets.json"
