set -e
I=/Users/josh/.local/share/rora-ios-device/bin/iphone
W=/Users/josh/.cache/rora-ios-tooling/wi
E=.b5-builds/client-3c540600-evidence
$W 'const e=document.querySelector("button[aria-label=Feed]");const r=e.getBoundingClientRect();return {path:location.pathname,rect:r.toJSON(),inert:e.closest("[inert]")?.tagName,hit:document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)?.outerHTML.slice(0,600)};' > "$E/feed-hit.json"
python3 "$E/tap-target.py" 'button[aria-label=Feed]' "$E/feed-nav-touch.json"
$I screenshot "$E/feed-nav.png" > "$E/feed-nav-capture.json"
$W "$(cat "$E/ui-probe.js")" > "$E/feed-nav.json"
