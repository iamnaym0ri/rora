set -eu
I=/Users/josh/.local/share/rora-ios-device/bin/iphone
W=/Users/josh/.cache/rora-ios-tooling/wi
E=/Users/josh/Projects/rora-main-b4/docs/reports/verse-batch6/imac/evidence/channel-hub
$I activate > "$E/activate.json"
$I screenshot "$E/01-main.png" > "$E/01-capture.json"
$W "$(cat /Users/josh/Projects/rora-main-b4/docs/reports/main-batch5/ios/release-55a42b25/evidence/preservation.js)" > "$E/preservation-before.json"
$W "$(cat /Users/josh/Projects/rora-main-b4/docs/reports/verse-batch6/imac/evidence/native-origin/baseline-assets.js)" > "$E/assets-before.json"
