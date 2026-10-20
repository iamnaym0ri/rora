set -eu
E=.b5-builds/release-1805fe28-evidence
I=/Users/josh/.local/share/rora-ios-device/bin/iphone
W=/Users/josh/.cache/rora-ios-tooling/wi
python3 "$E/tap-safe.py" '.main-comments-sheet button' Close comments-close
"$W" 'return {path:location.pathname,dialogs:document.querySelectorAll("[role=dialog]").length};' > "$E/comments-closed.json"
python3 "$E/tap-safe.py" '.main-verses-mobile-card[data-verse-id="1"] button' 'Open details for Aesthetic' detail-open
"$W" "$(cat "$E/ui-probe.js")" > "$E/detail.json"
"$I" screenshot "$E/detail.png"
