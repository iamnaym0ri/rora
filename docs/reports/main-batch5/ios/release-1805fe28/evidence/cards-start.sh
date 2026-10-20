set -eu
E=.b5-builds/release-1805fe28-evidence
W=/Users/josh/.cache/rora-ios-tooling/wi
I=/Users/josh/.local/share/rora-ios-device/bin/iphone
python3 "$E/tap-safe.py" 'button[aria-label="Verse Hub"]' 'Verse Hub' 'verse-hub'
$W "$(cat "$E/card-identity.js")" > "$E/cards-initial.json"
$I screenshot "$E/cards-initial.png" > "$E/cards-initial-capture.json"
