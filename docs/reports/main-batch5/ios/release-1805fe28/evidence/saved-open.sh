set -eu
E=.b5-builds/release-1805fe28-evidence
I=/Users/josh/.local/share/rora-ios-device/bin/iphone
W=/Users/josh/.cache/rora-ios-tooling/wi
python3 "$E/tap-safe.py" 'button' Saved saved-tab
"$W" "$(cat "$E/post-probe.js")" > "$E/saved.json"
"$I" screenshot "$E/saved.png"
