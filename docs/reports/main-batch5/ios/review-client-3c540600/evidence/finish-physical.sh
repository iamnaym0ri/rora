set -e
I=/Users/josh/.local/share/rora-ios-device/bin/iphone
W=/Users/josh/.cache/rora-ios-tooling/wi
E=.b5-builds/client-3c540600-evidence
$W 'return {path:location.pathname,dialog:document.querySelector("[role=dialog]")?.innerText,resources:performance.getEntriesByType("resource").filter(e=>e.name.includes("shared")||e.name.includes("verse-post")).map(e=>({name:e.name,duration:e.duration,responseStatus:e.responseStatus}))};' > "$E/saved-reader-error.json"
$I screenshot "$E/saved-reader-error.png" > "$E/saved-reader-error-capture.json"
$I tap 4 450 > "$E/saved-error-outside-touch.json"
$W 'const cards=[...document.querySelectorAll(".main-profile-saved-feed-card")];return cards.map((e,i)=>({i,label:e.getAttribute("aria-label"),text:e.innerText.slice(0,130),data:[...e.attributes].filter(a=>a.name.startsWith("data")).map(a=>[a.name,a.value])}));' > "$E/saved-inventory.json"
python3 "$E/tap-target.py" 'button[aria-label="Messages"]' "$E/final-messages-touch.json"
$W 'return {text:document.body.innerText.slice(-2500),path:location.pathname};' > "$E/final-messages.json"
