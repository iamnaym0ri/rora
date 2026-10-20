set -eu
E=.b5-builds/client-a422d174-evidence
I=/Users/josh/.local/share/rora-ios-device/bin/iphone
W=/Users/josh/.cache/rora-ios-tooling/wi
for kind in uncertain offline service; do
 python3 "$E/tap-safe.py" '[data-fixture-kind]' "Fixture $kind" "$kind-open"
 $W "$(cat "$E/inspect-modal.js")" > "$E/$kind-open.json"
 $I screenshot "$E/$kind-open.png" > "$E/$kind-open-capture.json"
 python3 "$E/tap-safe.py" '.rora-service-actions button' 'Close' "$kind-close" record
 $W "$(cat "$E/inspect-modal.js")" > "$E/$kind-closed.json"
 $I screenshot "$E/$kind-closed.png" > "$E/$kind-closed-capture.json"
 python3 - "$kind" <<'PY'
import json,sys
from pathlib import Path
p=Path('.b5-builds/client-a422d174-evidence');k=sys.argv[1];d=json.loads((p/(k+'-closed.json')).read_text())
assert d['layerCount']==d['resumeCount']==d['inertCount']==0,d
assert d['focus']['fixtureKind']==k,d
assert not d['body']['overflow'] and not d['body']['touchAction'] and not d['html']['overflow'],d
PY
done
