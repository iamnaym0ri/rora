set -e
I=/Users/josh/.local/share/rora-ios-device/bin/iphone
W=/Users/josh/.cache/rora-ios-tooling/wi
E=.b5-builds/client-3c540600-evidence
$I tap 65 138 > "$E/joined-return.json"
$I tap 313 415 > "$E/comments-touch.json"
$W "$(cat "$E/ui-probe.js")" > "$E/comments-before.json"
$I screenshot "$E/comments-before.png" > "$E/comments-before-capture.json"
