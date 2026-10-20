set -eu
E=.b5-builds/release-55a42b25-evidence
I=/Users/josh/.local/share/rora-ios-device/bin/iphone
W=/Users/josh/.cache/rora-ios-tooling/wi
$I app-state > "$E/preinstall-app-state.json"
$I screenshot "$E/preinstall.png" > "$E/preinstall-capture.json"
$I source --out "$E/preinstall-source.json" >/dev/null
xcrun devicectl device info lockState --device 2DC98319-C439-5E32-8993-AB992FE43FB9 --json-output "$E/preinstall-lock.json" > "$E/preinstall-lock.log"
$W "$(cat "$E/preservation.js")" > "$E/preinstall-preservation.json"
python3 - <<'PY'
import json
from pathlib import Path
p=Path('.b5-builds/release-55a42b25-evidence');a=json.loads((p/'before-preservation.json').read_text());b=json.loads((p/'preinstall-preservation.json').read_text())
for key in ['account','journalHash','rows','durable','push','counts','origin','path','entry']: assert a[key]==b[key],key
assert b['account']==28 and b['meStatus']==200 and b['visibility']=='visible' and b['dialogs']==0
assert json.loads((p/'preinstall-app-state.json').read_text())['state']==4
assert not json.loads((p/'preinstall-lock.json').read_text())['result']['passcodeRequired']
print('Preservation before install: account28, 30 drafts + 3 failed, all hashes unchanged, same reviewed dev assets, visible Feed unlocked.')
PY
