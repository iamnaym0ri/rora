set -e
I=/Users/josh/.local/share/rora-ios-device/bin/iphone
W=/Users/josh/.cache/rora-ios-tooling/wi
E=.b5-builds/client-3c540600-evidence
$I app-state > "$E/app-state.json"
$I screenshot "$E/before.png"
$W "$(cat "$E/preservation.js")" > "$E/before-preservation.json"
$W 'return {path:location.pathname,buttons:[...document.querySelectorAll("button,a")].filter(e=>e.getClientRects().length).map(e=>({text:(e.innerText||e.getAttribute("aria-label")||"").slice(0,60),rect:e.getBoundingClientRect().toJSON()})).filter(x=>x.text)}' > "$E/before-ui.json"
