set -e
E=/Users/josh/Projects/rora-main-b4/docs/reports/verse-batch6/imac/evidence/slice-review-56504e6f/retry-a2
A=/Users/josh/Projects/rora-main-b4/.b6-builds/unit-c-review-artifacts
I=/Users/josh/.local/share/rora-ios-device/bin/iphone
W=/Users/josh/.cache/rora-ios-tooling/wi
python3 "$E/verify-installed.py" ordinary
"$W" "$(cat "$E/preservation.js")" > "$A/private/after.json"
"$I" screenshot "$A/private/final-ordinary.png"
"$W" 'return {at:new Date().toISOString(),origin:location.origin,path:location.pathname,fixture:!!window.__B6_DEVICE_FIXTURE__,textScale:document.documentElement.style.webkitTextSizeAdjust,active:document.activeElement.tagName,dialogs:document.querySelectorAll("[role=dialog]").length,outer:{x:scrollX,y:scrollY}};' > "$E/ordinary-cleanup.json"
python3 "$E/verify-preservation.py"
