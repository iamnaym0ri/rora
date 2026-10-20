set -eu
E=.b5-builds/release-1805fe28-evidence
I=/Users/josh/.local/share/rora-ios-device/bin/iphone
W=/Users/josh/.cache/rora-ios-tooling/wi
"$W" 'const es=[...document.querySelectorAll(".main-profile-saved-feed-card")].filter(e=>e.getAttribute("aria-label")==="Open saved content: Drafts");if(!es.length)throw Error("Reader required");es[0].scrollIntoView({block:"center"});return {method:"DOM positioning only; native tap re-reads screen",label:es[0].getAttribute("aria-label"),matching:es.length,index:0};' > "$E/saved-position.json"
python3 "$E/tap-safe.py" '.main-profile-saved-feed-card::first' 'Open saved content: Drafts' saved-reader-open record
"$W" "$(cat "$E/post-probe.js")" > "$E/saved-reader-open.json"
"$I" screenshot "$E/saved-reader-open.png"
