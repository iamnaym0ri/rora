set -e
I=/Users/josh/.local/share/rora-ios-device/bin/iphone
W=/Users/josh/.cache/rora-ios-tooling/wi
E=.b5-builds/client-3c540600-evidence
$I tap 275 414 > "$E/profile-clean-dm-touch.json"
$I tap 130 80 > "$E/profile-clean-open-touch.json"
$W 'return {path:location.pathname,dialogs:document.querySelectorAll("[role=dialog]").length};' > "$E/profile-clean-before.json"
$I swipe 140 450 340 450 --ms 700 > "$E/profile-clean-nonedge-touch.json"
$W 'return {path:location.pathname,dialogs:document.querySelectorAll("[role=dialog]").length};' > "$E/profile-clean-nonedge.json"
$I record "$E/profile-clean-edge-frames" --seconds 4 > "$E/profile-clean-record.json" &
record_pid=$!
$I swipe 6 450 310 450 --ms 700 > "$E/profile-clean-edge-touch.json"
wait $record_pid
$W 'return {path:location.pathname,thread:!!document.querySelector(".main-dm-thread"),dialogs:document.querySelectorAll("[role=dialog]").length,text:document.body.innerText.slice(0,350)};' > "$E/profile-clean-edge.json"
$I screenshot "$E/profile-clean-edge.png" > "$E/profile-clean-edge-capture.json"
