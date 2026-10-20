set -e
I=/Users/josh/.local/share/rora-ios-device/bin/iphone
W=/Users/josh/.cache/rora-ios-tooling/wi
E=.b5-builds/client-3c540600-evidence
$I record "$E/profile-edge-frames" --seconds 4 > "$E/profile-edge-record.json" &
REC=$!
$I swipe 6 450 310 450 --ms 700 > "$E/profile-edge-touch.json"
wait $REC
$W "$(cat "$E/ui-probe.js")" > "$E/profile-edge.json"
$I tap 34 80 > "$E/dm-back-list-touch.json"
$I tap 66 828 > "$E/feed-touch.json"
$W 'const e=document.querySelector(".main-feed-packet-shell .main-recipe-card.is-reader");if(!e)throw Error("no Reader in loaded feed");e.scrollIntoView({block:"center"});return {method:"DOM positioning only; open is native touch",packet:e.closest(".main-feed-packet-shell")?.id};' > "$E/feed-reader-position.json"
python3 "$E/tap-target.py" '.main-feed-packet-shell .main-recipe-card.is-reader .main-reader-work-trigger' "$E/feed-reader-open-touch.json"
$W "$(cat "$E/ui-probe.js")" > "$E/feed-reader-open.json"
$I screenshot "$E/feed-reader-open.png" > "$E/feed-reader-open-capture.json"
python3 "$E/tap-target.py" '.main-feed-reader-overlay-footer .main-recipe-card-actions button:nth-child(4)' "$E/feed-reader-share-touch.json"
$W "$(cat "$E/ui-probe.js")" > "$E/feed-reader-share.json"
$I screenshot "$E/feed-reader-share.png" > "$E/feed-reader-share-capture.json"
