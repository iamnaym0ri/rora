set -e
I=/Users/josh/.local/share/rora-ios-device/bin/iphone
W=/Users/josh/.cache/rora-ios-tooling/wi
E=.b5-builds/client-3c540600-evidence
$I tap 285 225 > "$E/profile-share-touch.json"
$W "$(cat "$E/ui-probe.js")" > "$E/profile-share-before.json"
$I screenshot "$E/profile-share-before.png" > "$E/profile-share-before-capture.json"
python3 "$E/tap-target.py" '.main-share-recipient-search input' "$E/profile-share-focus.json"
$W "$(cat "$E/ui-probe.js")" > "$E/profile-share-keyboard.json"
$I screenshot "$E/profile-share-keyboard.png" > "$E/profile-share-keyboard-capture.json"
$I dismiss-keyboard > "$E/profile-share-dismiss.json"
python3 "$E/tap-target.py" '.main-share-sheet-close' "$E/profile-share-close.json"
$I tap 384 76 > "$E/menu-touch.json"
$W "$(cat "$E/ui-probe.js")" > "$E/menu.json"
$I screenshot "$E/menu.png" > "$E/menu-capture.json"
