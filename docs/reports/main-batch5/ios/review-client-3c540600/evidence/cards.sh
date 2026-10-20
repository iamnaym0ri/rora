set -e
I=/Users/josh/.local/share/rora-ios-device/bin/iphone
W=/Users/josh/.cache/rora-ios-tooling/wi
E=.b5-builds/client-3c540600-evidence
$I tap 207 828 > "$E/verses-touch.json"
$W "$(cat "$E/ui-probe.js")" > "$E/cards-joined.json"
$I screenshot "$E/cards-joined.png" > "$E/cards-joined-capture.json"
$I tap 158 138 > "$E/library-touch.json"
$W "$(cat "$E/ui-probe.js")" > "$E/cards-library.json"
$I screenshot "$E/cards-library.png" > "$E/cards-library-capture.json"
$I tap 254 138 > "$E/owned-touch.json"
$W "$(cat "$E/ui-probe.js")" > "$E/cards-owned.json"
$I screenshot "$E/cards-owned.png" > "$E/cards-owned-capture.json"
