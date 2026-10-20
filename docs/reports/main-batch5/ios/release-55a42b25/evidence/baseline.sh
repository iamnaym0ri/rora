set -eu
E=.b5-builds/release-55a42b25-evidence
I=/Users/josh/.local/share/rora-ios-device/bin/iphone
W=/Users/josh/.cache/rora-ios-tooling/wi
$I app-state > "$E/before-app-state.json"
$I screenshot "$E/before.png" > "$E/before-capture.json"
$I source --out "$E/before-source.json" >/dev/null
$W "$(cat "$E/preservation.js")" > "$E/before-preservation.json"
$W "$(cat "$E/baseline-assets.js")" > "$E/before-assets.json"
xcrun devicectl device info apps --device 2DC98319-C439-5E32-8993-AB992FE43FB9 --bundle-id com.rorasocial.app --json-output "$E/before-app.json" > "$E/before-app.log"
