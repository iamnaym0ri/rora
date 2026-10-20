set -eu
E=.b5-builds/client-a422d174-evidence
W=/Users/josh/.cache/rora-ios-tooling/wi
mv "$E/after-assets.json" "$E/after-assets-timeout.json"
$W 'return window.__b5AssetResult;' > "$E/after-assets.json"
python3 - <<'PY'
import json
from pathlib import Path
p=Path('.b5-builds/client-a422d174-evidence');d=json.loads((p/'after-assets.json').read_text());assert d=={'count':160,'matching':160,'mismatches':[]},d
b=json.loads((p/'before-preservation.json').read_text());a=json.loads((p/'after-preservation.json').read_text());assert b['journalHash']==a['journalHash'] and b['push']==a['push'] and b['rows']==a['rows']
PY
python3 "$E/tap-safe.py" 'button[aria-label="Feed"]' 'Feed' 'neutral-feed'
/bin/zsh "$E/observe-three.sh"
