#!/bin/zsh
set -eu
I=/Users/josh/.local/share/rora-ios-device/bin/iphone
W=/Users/josh/.cache/rora-ios-tooling/wi
E=docs/reports/main-batch5/ios/release-c61133d3/evidence
for spec in post:164 verse:189 profile:215 custom:242; do
  name=${spec%:*}
  y=${spec#*:}
  $I activate com.apple.mobilenotes
  $I screenshot "$E/link-cold-$name-notes.png"
  xcrun devicectl device info processes --device 2DC98319-C439-5E32-8993-AB992FE43FB9 --json-output /Users/josh/Projects/rora-main-b4/.b5-builds/release-c61133d3-evidence/processes.json >/dev/null
  app_pid=$(python3 - <<'PY'
import json
rows=json.load(open('/Users/josh/Projects/rora-main-b4/.b5-builds/release-c61133d3-evidence/processes.json'))['result']['runningProcesses']
app=[r for r in rows if r.get('executable','').endswith('/7FD5D1E7-DD47-4732-AB58-3BE4D27BABCB/App.app/App')]
assert len(app)==1, app
print(app[0]['processIdentifier'])
PY
)
  xcrun devicectl device process terminate --device 2DC98319-C439-5E32-8993-AB992FE43FB9 --pid "$app_pid" --json-output "$E/link-cold-$name-terminate.json"
  $I app-state com.rorasocial.app > "$E/link-cold-$name-stopped.json"
  $I tap 166 "$y"
  $W "$(cat $E/link-state.js)" > "$E/link-cold-$name.json"
  $I screenshot "$E/link-cold-$name.png"
done
