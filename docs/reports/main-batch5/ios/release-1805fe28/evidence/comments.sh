set -eu
E=.b5-builds/release-1805fe28-evidence
W=/Users/josh/.cache/rora-ios-tooling/wi
I=/Users/josh/.local/share/rora-ios-device/bin/iphone
python3 "$E/tap-safe.py" '.main-verses-mobile-card[data-verse-id="1"] button' '0 comments, open Verse comments' 'comments-open'
$W "$(cat "$E/ui-probe.js")" > "$E/comments-before.json"
$I screenshot "$E/comments-before.png" > "$E/comments-before-capture.json"
python3 "$E/tap-safe.py" 'textarea' 'Write a comment…' 'comments-keyboard' record
$W "$(cat "$E/ui-probe.js")" > "$E/comments-keyboard.json"
$I screenshot "$E/comments-keyboard.png" > "$E/comments-keyboard-capture.json"
