set -e
I=/Users/josh/.local/share/rora-ios-device/bin/iphone
W=/Users/josh/.cache/rora-ios-tooling/wi
E=.b5-builds/client-3c540600-evidence
$I activate > "$E/recovery-activate.json"
$I screenshot "$E/recovered.png" > "$E/recovered-capture.json"
$W "$(cat "$E/preservation.js")" > "$E/after-recovery-preservation.json"
$I tap 66 828 > "$E/feed-clean-touch.json"
$W "$(cat "$E/ui-probe.js")" > "$E/feed-clean.json"
