set -e
I=/Users/josh/.local/share/rora-ios-device/bin/iphone
W=/Users/josh/.cache/rora-ios-tooling/wi
E=.b5-builds/client-3c540600-evidence
$I tap 150 486 > "$E/post-share-focus-touch.json"
$W "$(cat "$E/ui-probe.js")" > "$E/post-share-keyboard.json"
$I screenshot "$E/post-share-keyboard.png" > "$E/post-share-keyboard-capture.json"
$I dismiss-keyboard > "$E/post-share-keyboard-dismiss.json"
$I tap 377 194 > "$E/post-share-close-touch.json"
$W 'return {path:location.pathname,parent:document.querySelectorAll(".main-feed-post-overlay-shell").length,share:document.querySelectorAll(".main-share-sheet-overlay").length,hit:document.elementFromPoint(200,450)?.className};' > "$E/feed-share-child-closed.json"
$I tap 4 450 > "$E/feed-reader-outside-touch.json"
$W 'return {parent:document.querySelectorAll(".main-feed-post-overlay-shell").length};' > "$E/feed-reader-closed.json"
$I tap 348 828 > "$E/profile-for-saved-touch.json"
$W 'const e=document.querySelector(".main-profile-section");if(e)e.scrollTop=0;return {path:location.pathname};' > "$E/profile-for-saved-setup.json"
$I tap 292 682 > "$E/saved-tab-touch.json"
$W "$(cat "$E/ui-probe.js")" > "$E/saved.json"
$I screenshot "$E/saved.png" > "$E/saved-capture.json"
