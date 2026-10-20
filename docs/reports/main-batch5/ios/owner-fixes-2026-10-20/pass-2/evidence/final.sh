set -eu
E=/Users/josh/Projects/rora-main-b4/.b5-builds/owner-fixes-dec33f21-evidence
I=/Users/josh/.local/share/rora-ios-device/bin/iphone
W=/Users/josh/.cache/rora-ios-tooling/wi
export WI_TOTAL=120 WI_WAIT=90
$W "$(cat "$E/ui-probe.js")" > "$E/final-ui.json"
$W 'return {leftovers:Object.keys(window).filter(k=>/^__(ownerFixes|wi_)/.test(k)&&window[k]!==undefined),profileInline:document.querySelector(".main-profile-section")?.getAttribute("style")||null,dialogs:document.querySelectorAll("[role=dialog]").length,path:location.pathname}' > "$E/final-diagnostics.json"
$I screenshot "$E/final-feed.png" > "$E/final-capture.json"
$I source --out "$E/final-source.json" >/dev/null
$W "$(cat "$E/preservation.js")" > "$E/final-preservation.json"
$I app-state > "$E/final-app-state.json"
xcrun devicectl device info apps --device 2DC98319-C439-5E32-8993-AB992FE43FB9 --bundle-id com.rorasocial.app --json-output "$E/final-app.json" > "$E/final-app.log"
