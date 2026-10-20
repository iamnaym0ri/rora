set -e
I=/Users/josh/.local/share/rora-ios-device/bin/iphone
W=/Users/josh/.cache/rora-ios-tooling/wi
E=.b5-builds/client-3c540600-evidence
$I tap 160 214 > "$E/settings-appearance-touch.json"
$W "$(cat "$E/ui-probe.js")" > "$E/settings-appearance.json"
$I swipe 140 450 340 450 --ms 600 > "$E/settings-appearance-nonedge-touch.json"
$W 'return {path:location.pathname};' > "$E/settings-appearance-nonedge.json"
$I record "$E/settings-edge-frames" --seconds 4 > "$E/settings-edge-record.json" &
REC=$!
$I swipe 6 450 310 450 --ms 700 > "$E/settings-appearance-edge-touch.json"
wait $REC
$W "$(cat "$E/ui-probe.js")" > "$E/settings-appearance-edge.json"
$I swipe 6 450 310 450 --ms 700 > "$E/settings-root-edge-touch.json"
$W "$(cat "$E/ui-probe.js")" > "$E/settings-root-edge.json"
$I tap 135 828 > "$E/messages-touch.json"
$W "$(cat "$E/ui-probe.js")" > "$E/messages.json"
$I screenshot "$E/messages.png" > "$E/messages-capture.json"
