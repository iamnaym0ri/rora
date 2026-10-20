set -e
I=/Users/josh/.local/share/rora-ios-device/bin/iphone
W=/Users/josh/.cache/rora-ios-tooling/wi
E=.b5-builds/client-3c540600-evidence
$I tap 348 828 > "$E/lifecycle-profile-touch.json"
$I tap 384 76 > "$E/lifecycle-menu-touch.json"
$I tap 200 546 > "$E/lifecycle-settings-touch.json"
$W 'return {path:location.pathname,buttons:[...document.querySelectorAll("button")].map(e=>({text:e.innerText,label:e.getAttribute("aria-label"),class:e.className,rect:e.getBoundingClientRect().toJSON()}))};' > "$E/lifecycle-settings.json"
