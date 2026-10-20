set -e
I=/Users/josh/.local/share/rora-ios-device/bin/iphone
W=/Users/josh/.cache/rora-ios-tooling/wi
E=.b5-builds/client-3c540600-evidence
$I tap 4 450 > "$E/incident-viewer-close.json"
python3 "$E/tap-target.py" 'button[aria-label="Leave call"]' "$E/incident-leave-call.json"
$W 'return {at:new Date().toISOString(),path:location.pathname,rooms:document.querySelectorAll(".main-vc-room-overlay").length,dialogs:[...document.querySelectorAll("[role=dialog]")].map(e=>e.innerText.slice(0,200)),text:document.body.innerText.slice(0,200),composer:[...document.querySelectorAll("textarea")].map(e=>e.value.length)};' > "$E/incident-after-leave.json"
