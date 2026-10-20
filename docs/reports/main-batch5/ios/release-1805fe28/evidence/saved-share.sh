set -eu
E=.b5-builds/release-1805fe28-evidence
I=/Users/josh/.local/share/rora-ios-device/bin/iphone
W=/Users/josh/.cache/rora-ios-tooling/wi
python3 "$E/tap-safe.py" '.main-feed-reader-overlay-footer button' Share saved-share-open record
"$W" "$(cat "$E/post-probe.js")" > "$E/saved-share.json"
"$W" "$(cat "$E/ui-probe.js")" > "$E/saved-share-ui.json"
"$I" screenshot "$E/saved-share.png"
