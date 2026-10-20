set -e
I=/Users/josh/.local/share/rora-ios-device/bin/iphone
W=/Users/josh/.cache/rora-ios-tooling/wi
E=.b5-builds/client-3c540600-evidence
$W "$(cat "$E/preservation.js")" > "$E/before-recovery-preservation.json"
xcrun devicectl device process launch --terminate-existing --device 2DC98319-C439-5E32-8993-AB992FE43FB9 com.rorasocial.app --json-output "$E/recovery-launch.json" > "$E/recovery-launch.log"
$I activate > "$E/recovery-activate.json"
$W "$(cat "$E/preservation.js")" > "$E/after-recovery-preservation.json"
$I screenshot "$E/recovered.png" > "$E/recovered-capture.json"
