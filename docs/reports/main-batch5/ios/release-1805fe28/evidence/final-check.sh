set -eu
E=.b5-builds/release-1805fe28-evidence
I=/Users/josh/.local/share/rora-ios-device/bin/iphone
W=/Users/josh/.cache/rora-ios-tooling/wi
python3 "$E/tap-safe.py" '.rora-service-dialog button' Close service-close
python3 "$E/tap-safe.py" '.main-dock-btn' Feed final-feed
"$W" 'const existed=Object.hasOwn(window,"__b5AssetResult");delete window.__b5AssetResult;return {removedOwnedAssetDiagnostic:existed,remaining:Object.keys(window).filter(k=>k.startsWith("__b5")),path:location.pathname,dialogs:document.querySelectorAll("[role=dialog]").length,callRooms:document.querySelectorAll(".main-call-room").length};' > "$E/cleanup.json"
"$W" "$(cat "$E/preservation.js")" > "$E/final-preservation.json"
"$I" screenshot "$E/final-feed.png"
"$I" source --out "$E/final-tree.json"
"$I" app-state > "$E/final-app-state.json"
