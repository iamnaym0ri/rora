set -eu
E=/Users/josh/Projects/rora-main-b4/.b5-builds/owner-fixes-dec33f21-evidence
I=/Users/josh/.local/share/rora-ios-device/bin/iphone
W=/Users/josh/.cache/rora-ios-tooling/wi
export WI_TOTAL=120 WI_WAIT=90
$I activate > "$E/before-activate.json"
$I app-state > "$E/before-app-state.json"
$I screenshot "$E/before.png" > "$E/before-capture.json"
$I source --out "$E/before-source.json" >/dev/null
$W "$(cat "$E/preservation.js")" > "$E/before-preservation.json"
$W "$(cat "$E/prev-assets.js")" > "$E/before-assets-prev.json"
xcrun devicectl device info apps --device 2DC98319-C439-5E32-8993-AB992FE43FB9 --bundle-id com.rorasocial.app --json-output "$E/before-app.json" > "$E/before-app.log"
