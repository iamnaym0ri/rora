set -eu
E=/Users/josh/Projects/rora-main-b4/.b5-builds/owner-fixes-dec33f21-evidence
APP=/Users/josh/Projects/rora-main-b4/.b5-builds/owner-fixes-dec33f21/rora-frontend/ios/DerivedData/Build/Products/Debug-iphoneos/App.app
I=/Users/josh/.local/share/rora-ios-device/bin/iphone
W=/Users/josh/.cache/rora-ios-tooling/wi
export WI_TOTAL=120 WI_WAIT=90
# Fresh readiness immediately before the install.
$I app-state > "$E/preinstall-app-state.json"
$I screenshot "$E/preinstall.png" > "$E/preinstall-capture.json"
$I source --out "$E/preinstall-source.json" >/dev/null
xcrun devicectl device info lockState --device 2DC98319-C439-5E32-8993-AB992FE43FB9 --json-output "$E/preinstall-lock.json" > "$E/preinstall-lock.log"
/Users/josh/.cache/rora-ios-tooling/venv/bin/pymobiledevice3 usbmux list > "$E/preinstall-usbmux.json"
$W "$(cat "$E/preservation.js")" > "$E/preinstall-preservation.json"
python3 - <<'PY'
import json
from pathlib import Path
p=Path('/Users/josh/Projects/rora-main-b4/.b5-builds/owner-fixes-dec33f21-evidence')
a=json.loads((p/'before-preservation.json').read_text());b=json.loads((p/'preinstall-preservation.json').read_text())
for key in ['account','journalHash','rows','durable','counts','origin','entry']: assert a[key]==b[key],key
# Persistent push keys must be unchanged; the optional installation hint is re-saved by the unchanged pushReconciler after
# resume/registration (R4 report) and must equal R4's recorded hash when present.
HINT='rora.push.installation.v1';R4HINT='39d31bd0be68f78079a29058a120a0a6d963dc21905b59eefe80a1364d62b1c3'
assert {k:v for k,v in a['push'].items() if k!=HINT}=={k:v for k,v in b['push'].items() if k!=HINT},'push'
assert b['push'].get(HINT,R4HINT)==R4HINT,'push hint'
assert b['account']==28 and b['meStatus']==200 and b['visibility']=='visible' and b['dialogs']==0 and b['focus'] in ('BODY',None),b['focus']
assert b['counts']=={'drafts':30,'actions':3,'mutations':0},b['counts']
assert json.loads((p/'preinstall-app-state.json').read_text())['state']==4
assert not json.loads((p/'preinstall-lock.json').read_text())['result']['passcodeRequired']
assert any(d.get('ConnectionType')=='USB' and d.get('UniqueDeviceID')=='00008030-000C4D5C346B402E' for d in json.loads((p/'preinstall-usbmux.json').read_text()))
print('Preinstall OK: wired, unlocked, Rora foreground, account 28, 30 drafts + 3 failed, hashes unchanged, no dialog/editor.')
PY
# One in-place install.
xcrun devicectl device install app --device 2DC98319-C439-5E32-8993-AB992FE43FB9 "$APP" --json-output "$E/install.json" > "$E/install.log"
$I activate > "$E/activate.json"
$W "$(cat "$E/preservation.js")" > "$E/after-preservation.json"
$W "$(cat "$E/assets.js")" > "$E/after-assets.json"
$W "$(cat "$E/ui-probe.js")" > "$E/installed-ui.json"
$I screenshot "$E/installed.png" > "$E/installed-capture.json"
xcrun devicectl device info apps --device 2DC98319-C439-5E32-8993-AB992FE43FB9 --bundle-id com.rorasocial.app --json-output "$E/after-app.json" > "$E/after-app.log"
echo INSTALL-DONE
