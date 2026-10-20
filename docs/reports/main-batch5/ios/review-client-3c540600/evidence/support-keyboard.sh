set -e
I=/Users/josh/.local/share/rora-ios-device/bin/iphone
W=/Users/josh/.cache/rora-ios-tooling/wi
E=.b5-builds/client-3c540600-evidence
$W "$(cat "$E/ui-probe.js")" > "$E/support-resting.json"
$I tap 150 600 > "$E/support-focus.json"
$W "$(cat "$E/ui-probe.js")" > "$E/support-keyboard.json"
$I screenshot "$E/support-keyboard.png" > "$E/support-keyboard-capture.json"
$I type 'q' > "$E/support-type.json"
$I dismiss-keyboard > "$E/support-dismiss-keyboard.json"
$I tap 8 80 > "$E/support-dirty-outside-touch.json"
$W "$(cat "$E/ui-probe.js")" > "$E/support-dirty-outside.json"
$I tap 150 600 > "$E/support-refocus.json"
$I type $'\b' > "$E/support-clear-probe.json"
$W 'return {length:document.querySelector(".main-support-sheet textarea")?.value.length};' > "$E/support-clear.json"
$I dismiss-keyboard > "$E/support-final-dismiss.json"
$I tap 8 80 > "$E/support-blank-outside-touch.json"
$W "$(cat "$E/ui-probe.js")" > "$E/support-blank-outside.json"
