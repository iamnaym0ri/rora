set -e
I=/Users/josh/.local/share/rora-ios-device/bin/iphone
W=/Users/josh/.cache/rora-ios-tooling/wi
E=.b5-builds/client-3c540600-evidence
$W 'const e=document.querySelector(".main-profile-saved-feed-card:has(.is-reader)");if(!e)throw Error("no saved Reader");e.scrollIntoView({block:"center"});return {method:"DOM positioning only",label:e.getAttribute("aria-label")};' > "$E/saved-reader-position.json"
python3 "$E/tap-target.py" '.main-profile-saved-feed-card:has(.is-reader)' "$E/saved-reader-open-touch.json"
$W "$(cat "$E/ui-probe.js")" > "$E/saved-reader-open.json"
$I screenshot "$E/saved-reader-open.png" > "$E/saved-reader-open-capture.json"
python3 "$E/tap-target.py" '.main-feed-reader-overlay-footer .main-recipe-card-actions button:nth-child(4)' "$E/saved-reader-share-touch.json"
$W "$(cat "$E/ui-probe.js")" > "$E/saved-reader-share.json"
$I screenshot "$E/saved-reader-share.png" > "$E/saved-reader-share-capture.json"
$I tap 377 194 > "$E/saved-reader-share-close-touch.json"
$W 'return {parent:document.querySelectorAll(".main-feed-post-overlay-shell").length,share:document.querySelectorAll(".main-share-sheet-overlay").length};' > "$E/saved-share-child-closed.json"
$I tap 4 450 > "$E/saved-reader-outside-touch.json"
