set -eu
E=.b5-builds/release-55a42b25-evidence
I=/Users/josh/.local/share/rora-ios-device/bin/iphone
W=/Users/josh/.cache/rora-ios-tooling/wi
NEEDS_FEED=$(python3 - <<'PY'
import json
from pathlib import Path
d=json.loads(Path('.b5-builds/release-55a42b25-evidence/installed-ui.json').read_text())
for k in ['fixtures','fixtureButtons','layers','resume','inert','dialogs']:assert d[k]==0,(k,d)
print('no' if d['path']=='/main/feed' else 'yes')
PY
)
if [ "$NEEDS_FEED" = yes ]; then
 python3 "$E/tap-safe.py" 'button[aria-label="Feed"]' Feed final-feed
fi
$W "$(cat "$E/ui-probe.js")" > "$E/final-ui.json"
$I screenshot "$E/final-feed.png" > "$E/final-capture.json"
$I source --out "$E/final-source.json" >/dev/null
$W "$(cat "$E/preservation.js")" > "$E/final-preservation.json"
$I app-state > "$E/final-app-state.json"
xcrun devicectl device info apps --device 2DC98319-C439-5E32-8993-AB992FE43FB9 --bundle-id com.rorasocial.app --json-output "$E/final-app.json" > "$E/final-app.log"
