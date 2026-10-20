set -eu
W=/Users/josh/.cache/rora-ios-tooling/wi
E=.b5-builds/release-1805fe28-evidence
$W "$(cat "$E/preservation.js")" > "$E/before-preservation.json"
$W "$(cat .b5-builds/client-3c540600-evidence/assets.js)" > "$E/before-assets.json"
xcrun devicectl device info apps --device 2DC98319-C439-5E32-8993-AB992FE43FB9 --bundle-id com.rorasocial.app --json-output "$E/before-app.json" > "$E/before-app.log"
