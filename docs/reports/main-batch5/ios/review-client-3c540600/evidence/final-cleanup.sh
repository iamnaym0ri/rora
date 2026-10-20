set -e
I=/Users/josh/.local/share/rora-ios-device/bin/iphone
W=/Users/josh/.cache/rora-ios-tooling/wi
E=.b5-builds/client-3c540600-evidence
python3 "$E/tap-target.py" 'button[aria-label="Back to conversations"]' "$E/final-return-list.json"
python3 "$E/tap-target.py" 'button[aria-label="Feed"]' "$E/final-return-feed.json"
$W 'delete window.__b5SwipeProbe;delete window.__b5AssetResult;return {path:location.pathname,dialogs:document.querySelectorAll("[role=dialog]").length,rooms:document.querySelectorAll(".main-vc-room-overlay").length};' > "$E/final-ui.json"
$W "$(cat "$E/preservation.js")" > "$E/final-preservation.json"
$I screenshot "$E/final-feed.png" > "$E/final-feed-capture.json"
