set -e
I=/Users/josh/.local/share/rora-ios-device/bin/iphone
W=/Users/josh/.cache/rora-ios-tooling/wi
E=.b5-builds/client-3c540600-evidence
$I tap 384 76 > "$E/settings-menu-touch.json"
$I tap 200 546 > "$E/settings-open-touch.json"
$W "$(cat "$E/ui-probe.js")" > "$E/settings.json"
$I screenshot "$E/settings.png" > "$E/settings-capture.json"
$I swipe 140 450 340 450 --ms 600 > "$E/settings-nonedge-touch.json"
$W 'return {path:location.pathname};' > "$E/settings-nonedge.json"
