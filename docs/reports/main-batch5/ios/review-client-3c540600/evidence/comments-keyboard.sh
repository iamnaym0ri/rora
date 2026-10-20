set -e
I=/Users/josh/.local/share/rora-ios-device/bin/iphone
W=/Users/josh/.cache/rora-ios-tooling/wi
E=.b5-builds/client-3c540600-evidence
$I record "$E/comments-keyboard-frames" --seconds 4 > "$E/comments-keyboard-record.json" &
REC=$!
$I tap 150 840 > "$E/comments-focus-touch.json"
wait $REC
$W "$(cat "$E/ui-probe.js")" > "$E/comments-keyboard.json"
$I screenshot "$E/comments-keyboard.png" > "$E/comments-keyboard-capture.json"
$I dismiss-keyboard > "$E/comments-keyboard-dismiss.json"
$I tap 380 521 > "$E/comments-close.json"
$I tap 200 300 > "$E/card-detail-touch.json"
$W "$(cat "$E/ui-probe.js")" > "$E/card-detail.json"
$I screenshot "$E/card-detail.png" > "$E/card-detail-capture.json"
