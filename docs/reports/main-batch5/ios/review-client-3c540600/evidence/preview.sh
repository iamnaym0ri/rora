set -e
I=/Users/josh/.local/share/rora-ios-device/bin/iphone
W=/Users/josh/.cache/rora-ios-tooling/wi
E=.b5-builds/client-3c540600-evidence
$I tap 200 716 > "$E/preview-touch.json"
$W "$(cat "$E/ui-probe.js")" > "$E/preview.json"
$I screenshot "$E/preview.png" > "$E/preview-capture.json"
$I swipe 140 450 340 450 --ms 600 > "$E/preview-nonedge-touch.json"
$W 'return {path:location.pathname,preview:!!document.querySelector(".main-verse-preview-page"),titles:[...document.querySelectorAll("h1,h2")].map(e=>e.innerText)}' > "$E/preview-nonedge.json"
$I record "$E/preview-edge-frames" --seconds 4 > "$E/preview-edge-record.json" &
REC=$!
$I swipe 6 450 310 450 --ms 700 > "$E/preview-edge-touch.json"
wait $REC
$W "$(cat "$E/ui-probe.js")" > "$E/preview-edge.json"
$I tap 348 828 > "$E/profile-touch.json"
$W "$(cat "$E/ui-probe.js")" > "$E/profile.json"
$I screenshot "$E/profile.png" > "$E/profile-capture.json"
