set -e
I=/Users/josh/.local/share/rora-ios-device/bin/iphone
W=/Users/josh/.cache/rora-ios-tooling/wi
E=.b5-builds/client-3c540600-evidence
$W 'const e=document.querySelector(".main-reader-work-trigger");if(!e)throw Error("no Reader");e.scrollIntoView({block:"center"});return {method:"DOM positioning only",text:e.innerText};' > "$E/chat-reader-position.json"
python3 "$E/tap-target.py" '.main-reader-work-trigger' "$E/chat-reader-open-touch.json"
$W 'return {path:location.pathname,text:[...document.querySelectorAll("[role=dialog],.main-feed-post-overlay-shell")].map(e=>e.innerText.slice(0,350)),reader:!!document.querySelector(".main-feed-reader-overlay-footer")};' > "$E/chat-reader-open.json"
$I screenshot "$E/chat-reader-open.png" > "$E/chat-reader-capture.json"
