set -e
I=/Users/josh/.local/share/rora-ios-device/bin/iphone
W=/Users/josh/.cache/rora-ios-tooling/wi
E=.b5-builds/client-3c540600-evidence
$I tap 275 414 > "$E/dm-open-touch.json"
$W "$(cat "$E/ui-probe.js")" > "$E/dm-open.json"
$I screenshot "$E/dm-open.png" > "$E/dm-open-capture.json"
$I swipe 140 480 340 480 --ms 600 > "$E/dm-nonedge-touch.json"
$W 'return {path:location.pathname,view:document.querySelector(".main-messages-section")?.dataset.phoneView};' > "$E/dm-nonedge.json"
$W "$(cat "$E/swipe-probe.js")" > "$E/dm-short-start.json"
$I record "$E/dm-short-frames" --seconds 4 > "$E/dm-short-record.json" &
REC=$!
$I swipe 6 480 54 480 --ms 850 > "$E/dm-short-touch.json"
wait $REC
$W 'return window.__b5SwipeProbe' > "$E/dm-short.json"
$W "$(cat "$E/swipe-probe.js")" > "$E/dm-long-start.json"
$I record "$E/dm-long-frames" --seconds 4 > "$E/dm-long-record.json" &
REC=$!
$I swipe 6 480 310 480 --ms 700 > "$E/dm-long-touch.json"
wait $REC
$W 'return window.__b5SwipeProbe' > "$E/dm-long.json"
$I screenshot "$E/dm-returned.png" > "$E/dm-returned-capture.json"
$I tap 275 414 > "$E/dm-reopen-touch.json"
$W "$(cat "$E/ui-probe.js")" > "$E/dm-reopened.json"
