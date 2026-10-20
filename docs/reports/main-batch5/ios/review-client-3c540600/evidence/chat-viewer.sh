set -e
I=/Users/josh/.local/share/rora-ios-device/bin/iphone
W=/Users/josh/.cache/rora-ios-tooling/wi
E=.b5-builds/client-3c540600-evidence
$I tap 230 530 > "$E/chat-work-open-touch.json"
$W "$(cat "$E/ui-probe.js")" > "$E/chat-work-open.json"
$I screenshot "$E/chat-work-open.png" > "$E/chat-work-open-capture.json"
$I tap 4 450 > "$E/chat-work-outside-touch.json"
$W 'return {path:location.pathname,postViews:document.querySelectorAll(".main-feed-post-overlay-shell").length,legacy:document.querySelectorAll(".main-shared-verse-dialog").length};' > "$E/chat-work-outside.json"
$I tap 130 80 > "$E/other-profile-touch.json"
$W "$(cat "$E/ui-probe.js")" > "$E/other-profile.json"
$I screenshot "$E/other-profile.png" > "$E/other-profile-capture.json"
