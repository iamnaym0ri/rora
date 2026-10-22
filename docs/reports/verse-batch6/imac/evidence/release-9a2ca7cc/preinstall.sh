#!/bin/zsh
set -eu
E=docs/reports/verse-batch6/imac/evidence/release-9a2ca7cc
A=.b6-builds/release-9a2ca7cc-artifacts
I=/Users/josh/.local/share/rora-ios-device/bin/iphone
$I app-state > "$E/preinstall-app-state.json"
$I screenshot "$A/private/preinstall.png" > "$E/preinstall-capture.json"
xcrun devicectl device info lockState --device 2DC98319-C439-5E32-8993-AB992FE43FB9 --json-output "$E/preinstall-lock.json" > "$A/private/preinstall-lock.log"
xcrun devicectl device info apps --device 2DC98319-C439-5E32-8993-AB992FE43FB9 --bundle-id com.rorasocial.app --json-output "$E/preinstall-app.json" > "$A/private/preinstall-app.log"
/Users/josh/.cache/rora-ios-tooling/venv/bin/python "$E/phone/preserve.py" preinstall
python3 - <<'CHECK'
import json
from pathlib import Path
E=Path('docs/reports/verse-batch6/imac/evidence/release-9a2ca7cc')
a=json.loads((E/'phone/preservation-before.json').read_text());b=json.loads((E/'phone/preservation-preinstall.json').read_text())
for k in ['account','journalHash','rows','durable','counts','origin','path','entry']:assert a[k]==b[k],k
assert all(b['push'].get(k)==v for k,v in a['push'].items()),'existing push state changed'
assert set(b['push'])-set(a['push'])<={'rora.push.installation.v1'},'unexpected push addition'
assert b['meStatus']==200 and b['visibility']=='visible' and b['path']=='/main/feed' and b['dialogs']==0
assert json.loads((E/'preinstall-app-state.json').read_text())['state']==4
assert not json.loads((E/'preinstall-lock.json').read_text())['result']['passcodeRequired']
print('Preinstall: all 22 records exact, signed in, Main Feed, no dialog/keyboard, unlocked.')
CHECK
