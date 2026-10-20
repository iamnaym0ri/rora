set -eu
E=/Users/josh/Projects/rora-main-b4/.b5-builds/owner-fixes-ceadd08d-evidence
I=/Users/josh/.local/share/rora-ios-device/bin/iphone
W=/Users/josh/.cache/rora-ios-tooling/wi
$W "$(cat "$E/ui-probe.js")" > "$E/installed-ui.json"
$I screenshot "$E/installed.png" > "$E/installed-capture.json"
xcrun devicectl device info apps --device 2DC98319-C439-5E32-8993-AB992FE43FB9 --bundle-id com.rorasocial.app --json-output "$E/after-app.json" > "$E/after-app.log"
