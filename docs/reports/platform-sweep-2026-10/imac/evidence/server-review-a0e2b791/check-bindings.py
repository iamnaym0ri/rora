import hashlib
import json
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parents[6]
BASE = '73bce26d5e376b37fd4cc7bfb8260de890df593e'
HEAD = 'a0e2b791954248302678fa06d100cd6604259201'
CLIENT = '588531a357ad7aa771a45c7cd7622235638ae762'

def blob(ref, path):
    assert not path.startswith('docs/parking')
    return subprocess.check_output(['git', 'show', f'{ref}:{path}'], cwd=ROOT)

before = json.loads(blob(BASE, 'shared/legal/release.json'))
after = json.loads(blob(HEAD, 'shared/legal/release.json'))
request_bytes = blob(CLIENT, 'docs/reports/platform-sweep-2026-10/android/legal-binding-request.json')
request = json.loads(request_bytes)
old = before.pop('sourceBindings')
new = after.pop('sourceBindings')
assert before == after and after['activationAllowed'] is False
changed = {p: h for p, h in new.items() if old.get(p) != h}
assert not (old.keys() - new.keys())
assert len(new) == 356 and len(changed) == 10
client_changed = {p: h for p, h in changed.items() if p.startswith('rora-frontend/')}
assert len(client_changed) == 8
assert set(new.keys() - old.keys()) == set(request['newFiles'])
for path, entry in request['files'].items():
    assert new[path] == entry['required']
for path, value in request['newFiles'].items():
    assert new[path] == value

# Check all bindings against server blobs, substituting only the eight offered
# client paths. This proves the fold; it is not an assembly/build claim.
paths = list(new)
specs = [f'{CLIENT if p in client_changed else HEAD}:{p}' for p in paths]
assert not any('docs/parking' in p for p in paths)
data = subprocess.check_output(['git', 'cat-file', '--batch'], input=('\n'.join(specs)+'\n').encode(), cwd=ROOT)
offset = 0
for path in paths:
    end = data.index(b'\n', offset)
    info = data[offset:end].split()
    assert len(info) == 3 and info[1] == b'blob', (path, info)
    size = int(info[2])
    content = data[end+1:end+1+size]
    assert hashlib.sha256(content).hexdigest() == new[path], path
    offset = end+size+2

freeze_path = 'backend-logic/tests/commandPanelFreeze/frozen/intent-surface.json'
freeze_old = blob(BASE, freeze_path)
freeze_new = blob(HEAD, freeze_path)
assert freeze_old.count(b'db683bd781e7c9ad') == 1
assert freeze_old.replace(b'db683bd781e7c9ad', b'14969fcfa376221a') == freeze_new
print(json.dumps({
    'source': HEAD, 'base': BASE, 'client': CLIENT,
    'requestSha256': hashlib.sha256(request_bytes).hexdigest(),
    'bindingCount': len(new), 'changedBindings': changed,
    'all356MatchServerPlusEightOfferedClientBlobs': True,
    'requestFilesMatch': len(request['files']), 'requestNewFilesMatch': len(request['newFiles']),
    'nonBindingFieldsUnchanged': True, 'activationAllowed': False,
    'freezeOnlyChange': 'POST_CREATED db683bd781e7c9ad -> 14969fcfa376221a',
}, indent=2))
