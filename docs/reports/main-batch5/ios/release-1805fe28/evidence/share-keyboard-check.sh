set -eu
E=.b5-builds/release-1805fe28-evidence
I=/Users/josh/.local/share/rora-ios-device/bin/iphone
W=/Users/josh/.cache/rora-ios-tooling/wi
python3 "$E/tap-safe.py" '.main-share-sheet-overlay input' 'Search friends' share-keyboard-focus record
"$W" "$(cat "$E/ui-probe.js")" > "$E/share-keyboard.json"
"$I" screenshot "$E/share-keyboard.png"
"$I" dismiss-keyboard > "$E/share-dismiss-keyboard.json"
python3 "$E/tap-safe.py" '.main-share-sheet-close' 'Close share sheet' share-close
"$W" 'return {path:location.pathname,parent:document.querySelectorAll(".main-feed-post-overlay-shell").length,share:document.querySelectorAll(".main-share-sheet-overlay").length};' > "$E/share-child-closed.json"
"$I" screenshot "$E/share-child-closed.png"
python3 "$E/outside-safe.py" '.main-feed-post-overlay-backdrop' '.main-feed-post-overlay-shell' saved-outside
"$W" 'return {path:location.pathname,parent:document.querySelectorAll(".main-feed-post-overlay-shell").length,share:document.querySelectorAll(".main-share-sheet-overlay").length,dialogs:document.querySelectorAll("[role=dialog]").length};' > "$E/saved-outside.json"
