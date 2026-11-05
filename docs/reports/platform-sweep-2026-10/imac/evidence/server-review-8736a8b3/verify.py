#!/usr/bin/env python3
"""Offline exact-blob audit of the PS-UX-IOS-720 server freeze/binding fold."""
import collections
import datetime
import hashlib
import io
import json
import pathlib
import subprocess
import tarfile
import tempfile

REPO = pathlib.Path(__file__).resolve().parents[6]
OUT = pathlib.Path(__file__).resolve().parent
BASE = '7bff04a5208d3b596a9767588555051c91cccf03'
SERVER = '8736a8b3fb4503856fb1c97f65daf38ebf98f821'
CLIENT = '8c76f5018be2b935750ba35dbb26b5f044f20f41'
NODE = pathlib.Path.home() / '.local/share/rora-relay/node-v22.23.3-darwin-x64/bin/node'
FROZEN = 'backend-logic/tests/commandPanelFreeze/frozen/'
INTENT = FROZEN + 'intent-surface.json'
INVENTORY = FROZEN + 'command-inventory.json'
LEGAL = 'shared/legal/release.json'
NAV = 'rora-frontend/src/verseNav.jsx'
REQUEST = 'docs/reports/platform-sweep-2026-10/android/ps720-server-refresh-request.json'

def git(*args):
    return subprocess.check_output(['git', *args], cwd=REPO)

def blob(commit, path):
    return git('show', f'{commit}:{path}')

def data(commit, path):
    return json.loads(blob(commit, path))

def sha(raw):
    return hashlib.sha256(raw).hexdigest()

def changes(a, b, path=()):
    assert type(a) is type(b), ('type mismatch', path)
    if isinstance(a, dict):
        assert a.keys() == b.keys(), ('key mismatch', path)
        return sum((changes(a[k], b[k], (*path, k)) for k in a), [])
    if isinstance(a, list):
        assert len(a) == len(b), ('length mismatch', path)
        return sum((changes(x, y, (*path, i)) for i, (x, y) in enumerate(zip(a, b))), [])
    return [] if a == b else [{'path': list(path), 'old': a, 'new': b}]

changed = git('diff', '--name-only', BASE, SERVER).decode().splitlines()
product = [p for p in changed if not p.startswith('docs/reports/platform-sweep-2026-10/server/')]
assert sorted(product) == sorted([INTENT, INVENTORY, LEGAL]), product
for root in ['backend-logic', 'shared', 'infra', 'rora-admin-portal', '.github']:
    assert not git('diff', '--name-only', BASE, CLIENT, '--', root), root
request = data(CLIENT, REQUEST)
assert request['base'] == '6b725e84c5d31cb3cd5bdcda0a0b541f72f93339'
assert sha(blob(CLIENT, REQUEST)).startswith('493b6818')
assert request['boundFile'] == NAV
old_intent, new_intent = data(BASE, INTENT), data(SERVER, INTENT)
old_inv, new_inv = data(BASE, INVENTORY), data(SERVER, INVENTORY)
idiff = changes(old_intent, new_intent)
vdiff = changes(old_inv, new_inv)
assert len(idiff) == 3 and all(d['path'][0] == 'arms' and d['path'][-1] == 'bodyHash' for d in idiff)
assert len(vdiff) == 126 and all(d['path'][0] == 'commands' and d['path'][-1] == 'handlerBodyHash' for d in vdiff)
actual_arms = [{'intents': old_intent['arms'][d['path'][1]]['intents'], 'old': d['old'], 'required': d['new']} for d in idiff]
assert actual_arms == request['arms']
actual_rows = [{'recipeKey': old_inv['commands'][d['path'][1]]['recipeKey'], 'id': old_inv['commands'][d['path'][1]]['id'], 'intent': old_inv['commands'][d['path'][1]]['intent'], 'old': d['old'], 'required': d['new']} for d in vdiff]
assert actual_rows == request['rows'] and request['inventoryRowCount'] == len(actual_rows)
assert len({(r['recipeKey'], r['id']) for r in actual_rows}) == 126
for path in [INTENT, INVENTORY]:
    for commit in [BASE, SERVER]:
        assert (json.dumps(data(commit, path), indent=2, ensure_ascii=False) + '\n').encode() == blob(commit, path)
old_legal, new_legal = data(BASE, LEGAL), data(SERVER, LEGAL)
legal_diff = changes(old_legal, new_legal)
assert len(legal_diff) == 1 and NAV in legal_diff[0]['path']
assert legal_diff[0]['old'] == request['legalBinding']['current']
assert legal_diff[0]['new'] == request['legalBinding']['required'] == sha(blob(CLIENT, NAV))
assert blob(BASE, LEGAL).replace(legal_diff[0]['old'].encode(), legal_diff[0]['new'].encode()) == blob(SERVER, LEGAL)
assert new_legal['activationAllowed'] is False

# Only explicit, non-secret source paths are materialized. No parking/docs, env,
# credentials, repository history, dependencies or another checkout are copied.
paths = [
    'rora-frontend/src', 'rora-frontend/package.json',
    'backend-logic/package.json', 'backend-logic/tests/commandPanelFreeze',
    'backend-logic/tests/commandPanelFreeze.contract.mjs',
    'backend-logic/verseArch', 'shared',
]
scratch = pathlib.Path(tempfile.mkdtemp(prefix='server-review-8736a8b3-', dir=REPO / '.b6-builds'))
archive = git('archive', CLIENT, *paths)
with tarfile.open(fileobj=io.BytesIO(archive)) as tf:
    for member in tf.getmembers():
        assert not member.issym() and not member.islnk() and '..' not in pathlib.PurePosixPath(member.name).parts
    tf.extractall(scratch)
code = "import {buildAll} from './backend-logic/tests/commandPanelFreeze/regenerate.mjs'; process.stdout.write(JSON.stringify(buildAll()));"
generated = json.loads(subprocess.check_output([str(NODE), '--input-type=module', '-e', code], cwd=scratch))
recomputed = {}
for name, generated_payload in generated.items():
    current = data(SERVER, FROZEN + name)
    diff = changes(current, generated_payload)
    if name == 'intent-surface.json':
        assert all(d['path'][0] == 'arms' and d['path'][-1] in ('line', 'bodyChars') for d in diff), diff[:3]
    elif name == 'command-inventory.json':
        assert all(d['path'][0] == 'commands' and d['path'][-1] == 'verseNavLine' for d in diff), diff[:3]
    else:
        assert not diff, name
        assert (json.dumps(generated_payload, indent=2, ensure_ascii=False) + '\n').encode() == blob(SERVER, FROZEN + name), name
    recomputed[name] = {'non_positional_mismatches': 0, 'positional_fields_left_unchanged': len(diff), 'generated_sha256': sha((json.dumps(generated_payload, indent=2, ensure_ascii=False) + '\n').encode())}
# Run the original, byte-identical freeze contract with only the reviewed fold.
for path in [INTENT, INVENTORY]:
    (scratch / path).write_bytes(blob(SERVER, path))
assert blob(CLIENT, 'backend-logic/tests/commandPanelFreeze.contract.mjs') == blob(SERVER, 'backend-logic/tests/commandPanelFreeze.contract.mjs')
run = subprocess.run([str(NODE), 'backend-logic/tests/commandPanelFreeze.contract.mjs'], cwd=scratch, stdout=subprocess.PIPE, stderr=subprocess.STDOUT)
(OUT / 'freeze-contract.txt').write_bytes(run.stdout)
assert run.returncode == 0, run.stdout.decode()[-3000:]
guards = {}
for commit in [BASE, SERVER, CLIENT, git('rev-parse', 'HEAD').decode().strip()]:
    guards[commit] = {}
    for path in ['rora-frontend/vercel.json', 'rora-landing/vercel.json', 'rora-waitlist/vercel.json']:
        assert data(commit, path)['git']['deploymentEnabled'] is False
        guards[commit][path] = False
receipt = {
    'timestamp_utc': datetime.datetime.now(datetime.timezone.utc).isoformat(),
    'proof': 'C: offline exact-source derivation and original freeze contract; no phone/live claim',
    'verdict': 'review-pass', 'source': SERVER, 'base': BASE, 'android_source': CLIENT,
    'request_sha256': sha(blob(CLIENT, REQUEST)),
    'all_changed_paths': changed, 'product_paths': product,
    'intent_hash_changes': actual_arms, 'inventory_hash_count': len(actual_rows),
    'inventory_intent_counts': dict(collections.Counter(r['intent'] for r in actual_rows)),
    'requested_rows_exact_and_unique': True, 'all_other_committed_fields_unchanged': True,
    'recomputed_from_exact_android': recomputed,
    'legal_diff': legal_diff, 'activationAllowed': new_legal['activationAllowed'],
    'freeze_contract_exit': run.returncode, 'freeze_contract_output': run.stdout.decode().strip(),
    'deploy_guards': guards, 'node_version': subprocess.check_output([str(NODE), '--version']).decode().strip(),
    'scratch': str(scratch.relative_to(REPO)),
    'limits': ['PS-UX-IOS-720 client behavior/physical parity remains open until corrected client-source review.', 'No build, install, phone, production or environment action. Prior #1539/#1557 accepted facets carry.']
}
(OUT / 'verification.json').write_text(json.dumps(receipt, indent=2) + '\n')
print(json.dumps({k: receipt[k] for k in ['verdict', 'source', 'request_sha256', 'inventory_intent_counts', 'freeze_contract_output', 'activationAllowed']}, indent=2))
