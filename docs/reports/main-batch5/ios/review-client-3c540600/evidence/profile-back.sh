set -e
I=/Users/josh/.local/share/rora-ios-device/bin/iphone
W=/Users/josh/.cache/rora-ios-tooling/wi
E=.b5-builds/client-3c540600-evidence
$I swipe 140 450 340 450 --ms 600 > "$E/profile-nonedge-touch.json"
$W 'return {path:location.pathname};' > "$E/profile-nonedge.json"
$I tap 378 203 > "$E/profile-more-touch.json"
$W "$(cat "$E/ui-probe.js")" > "$E/profile-more.json"
$I screenshot "$E/profile-more.png" > "$E/profile-more-capture.json"
