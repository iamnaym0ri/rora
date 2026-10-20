set -eu
E=.b5-builds/release-1805fe28-evidence
I=/Users/josh/.local/share/rora-ios-device/bin/iphone
W=/Users/josh/.cache/rora-ios-tooling/wi
python3 "$E/tap-safe.py" 'textarea' 'Write a comment' comments-keyboard-focus record
"$W" "$(cat "$E/ui-probe.js")" > "$E/comments-keyboard.json"
"$I" screenshot "$E/comments-keyboard.png"
"$I" dismiss-keyboard > "$E/comments-dismiss-keyboard.json"
"$W" "$(cat "$E/ui-probe.js")" > "$E/comments-dismissed.json"
"$I" screenshot "$E/comments-dismissed.png"
