set -eu
E=.b5-builds/release-1805fe28-evidence
I=/Users/josh/.local/share/rora-ios-device/bin/iphone
W=/Users/josh/.cache/rora-ios-tooling/wi
python3 "$E/tap-safe.py" '.main-verses-mobile-detail-actions button' Preview preview-open
"$W" "$(cat "$E/ui-probe.js")" > "$E/preview.json"
"$I" screenshot "$E/preview.png"
python3 "$E/swipe-preview.py" nonedge
python3 "$E/swipe-preview.py" edge
"$I" screenshot "$E/preview-return.png"
