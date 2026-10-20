set -e
I=/Users/josh/.local/share/rora-ios-device/bin/iphone
W=/Users/josh/.cache/rora-ios-tooling/wi
E=.b5-builds/client-3c540600-evidence
$W 'return {dialogs:[...document.querySelectorAll("[role=dialog]")].map(e=>({text:e.innerText,html:e.innerHTML.slice(-1600)}))};' > "$E/service-timeout.json"
$I tap 300 553 > "$E/service-timeout-close.json"
$W 'return {dialogs:[...document.querySelectorAll("[role=dialog]")].map(e=>e.innerText)};' > "$E/service-close-state.json"
python3 "$E/tap-target.py" 'button[aria-label="Messages"]' "$E/final-messages-touch.json"
$W 'return {text:document.body.innerText.slice(-2200),path:location.pathname};' > "$E/final-messages.json"
