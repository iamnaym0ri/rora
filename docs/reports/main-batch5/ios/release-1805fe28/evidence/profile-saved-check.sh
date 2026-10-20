set -eu
E=.b5-builds/release-1805fe28-evidence
I=/Users/josh/.local/share/rora-ios-device/bin/iphone
W=/Users/josh/.cache/rora-ios-tooling/wi
python3 "$E/tap-safe.py" '.main-dock-btn' Profile profile-open
"$W" "$(cat "$E/post-probe.js")" > "$E/profile.json"
"$I" screenshot "$E/profile.png"
