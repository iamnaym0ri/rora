set -e
I=/Users/josh/.local/share/rora-ios-device/bin/iphone
W=/Users/josh/.cache/rora-ios-tooling/wi
E=.b5-builds/client-3c540600-evidence
$I tap 200 714 > "$E/support-touch.json"
$W "$(cat "$E/ui-probe.js")" > "$E/support-before.json"
$I screenshot "$E/support-before.png" > "$E/support-before-capture.json"
