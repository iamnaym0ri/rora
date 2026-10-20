set -e
I=/Users/josh/.local/share/rora-ios-device/bin/iphone
W=/Users/josh/.cache/rora-ios-tooling/wi
E=.b5-builds/client-3c540600-evidence
$I tap 200 714 > "$E/block-open-touch.json"
$W "$(cat "$E/ui-probe.js")" > "$E/block-before.json"
$I screenshot "$E/block-before.png" > "$E/block-before-capture.json"
$I tap 4 450 > "$E/block-outside-touch.json"
$W "$(cat "$E/ui-probe.js")" > "$E/block-after.json"
