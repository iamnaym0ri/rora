set -e
I=/Users/josh/.local/share/rora-ios-device/bin/iphone
W=/Users/josh/.cache/rora-ios-tooling/wi
E=.b5-builds/client-3c540600-evidence
$W 'return {path:location.pathname,dialogs:[...document.querySelectorAll("[role=dialog]")].map(e=>e.innerText.slice(0,300)),input:[...document.querySelectorAll("textarea")].map(e=>({chars:e.value.length})),sendDisabled:document.querySelector(".main-chat-send-btn")?.disabled};' > "$E/navigation-safety.json"
python3 "$E/tap-target.py" 'button[aria-label="Back to conversations"]' "$E/final-back-list-touch.json"
python3 "$E/tap-target.py" 'button[aria-label="Profile"]' "$E/final-profile-touch.json"
python3 "$E/tap-target.py" 'button[aria-label="Open menu"]' "$E/final-menu-touch.json"
$W 'return {path:location.pathname,buttons:[...document.querySelectorAll("button")].filter(e=>e.getBoundingClientRect().width&&e.getBoundingClientRect().y>100).map(e=>({text:e.innerText,label:e.getAttribute("aria-label"),class:e.className,rect:e.getBoundingClientRect().toJSON()}))};' > "$E/final-menu.json"
