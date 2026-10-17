"""Audit a blocked capture boundary; not a UI test or proof of preservation."""
import hashlib
import json
from pathlib import Path
import subprocess
import sys

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[4]
sha = lambda b: hashlib.sha256(b).hexdigest()
e = json.loads((HERE / 'evidence.json').read_text())
a = [json.loads(line) for line in (HERE / 'actions.jsonl').read_text().splitlines()]
assert a == e['actions']
assert [r['operation'] for r in a] == ['app-state', 'screenshot', 'inspect', 'inspect']
assert [r['exit'] for r in a] == [0, 0, 2, 2]
assert e['appState'] == {'ok': True, 'state': 2}
assert e['lockRelease'] == json.loads((HERE / 'lock-release.json').read_text()) == {'ok': True, 'holder': None}
assert e['preparedProbe']['executed'] is False
assert sha((HERE / e['preparedProbe']['file']).read_bytes()) == e['preparedProbe']['sha256']
for n, r in e['inspections'].items():
    assert r == {'ok': False, 'error': 'no Rora page (app not running, or not an inspectable build)'}
for f, h in e['inputArtifactHashes'].items():
    assert sha(subprocess.check_output(['git', 'show', e['inputSource'] + ':docs/reports/main-batch4/' + f], cwd=ROOT)) == h
for f, h in e['runtimeTrees'].items():
    for c in [e['sourceBase'], e['inputSource'], '8de78a8b100e91055ed02401c9864bdb53af21c2']:
        assert subprocess.check_output(['git', 'rev-parse', c + ':' + f], cwd=ROOT, text=True).strip() == h
published = '--published' in sys.argv
if not published:
    for r in a:
        assert sha((HERE / r['result']).read_bytes()) == r['result_sha256']
    assert json.loads((HERE / a[0]['result']).read_text()) == e['appState']
    for r in a[2:]:
        assert json.loads((HERE / r['result']).read_text()) == e['inspections'][r['name']]
    assert sha((HERE / e['capture']['file']).read_bytes()) == e['capture']['sha256']
print(json.dumps({'pass': True, 'mode': 'published summaries' if published else 'local raw receipts',
                  'commands': 4, 'inputArtifacts': 4, 'nativeInputCommands': 0,
                  'failedReadOnlyInspections': 2, 'lockReleased': True,
                  'freshPreservationVerified': False}))
