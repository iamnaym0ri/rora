set -eu
E=.b5-builds/release-1805fe28-evidence
W=/Users/josh/.cache/rora-ios-tooling/wi
I=/Users/josh/.local/share/rora-ios-device/bin/iphone
python3 "$E/tap-safe.py" 'button[role="tab"]' 'Library' 'library'
$W "$(cat "$E/card-identity.js")" > "$E/cards-library.json"
$I screenshot "$E/cards-library.png" > "$E/cards-library-capture.json"
python3 "$E/tap-safe.py" 'button[role="tab"]' 'Owned' 'owned'
$W "$(cat "$E/card-identity.js")" > "$E/cards-owned.json"
$I screenshot "$E/cards-owned.png" > "$E/cards-owned-capture.json"
python3 "$E/tap-safe.py" 'button[role="tab"]' 'Joined' 'joined-return'
$W 'return {path:location.pathname,card:document.querySelector(".main-verses-mobile-card")?.innerText};' > "$E/joined-return.json"
