"""Verify exact review snapshot, bounded diff, legal binding and carried trees."""
from pathlib import Path
import hashlib
import json
import subprocess

repo = next(p for p in Path(__file__).resolve().parents if (p / '.git').exists())
head = '3ea20bb25922dc3d65add57c69979db2ea2953bb'
base = 'd36df7d993a6b64a7e58c3225c0015088228b33f'
snapshot = repo / '.b6-builds/server-review-3ea20bb2'


def git(*args):
    return subprocess.check_output(['git', *args], cwd=repo)


changed = git('diff', '--name-only', base, head).decode().splitlines()
product = [p for p in changed if not p.startswith('docs/')]
assert product == ['backend-logic/tests/verseB6ChannelHistoryAndGrants.test.mjs',
                   'backend-logic/verseArch/verseService.js', 'shared/legal/release.json']
count = 0
for record in git('ls-tree', '-r', '-z', head, 'backend-logic', 'shared').split(b'\0'):
    if not record:
        continue
    metadata, path = record.split(b'\t', 1)
    mode, kind, blob = metadata.decode().split()
    assert kind == 'blob' and mode != '120000'
    data = (snapshot / path.decode()).read_bytes()
    assert hashlib.sha1(b'blob ' + str(len(data)).encode() + b'\0' + data).hexdigest() == blob
    count += 1

old = json.loads(git('show', f'{base}:shared/legal/release.json'))
new = json.loads(git('show', f'{head}:shared/legal/release.json'))
assert new['activationAllowed'] is False
binding_changes = [p for p in new['sourceBindings'] if old['sourceBindings'].get(p) != new['sourceBindings'][p]]
assert binding_changes == ['backend-logic/verseArch/verseService.js']
assert old.keys() == new.keys()
assert all(old[k] == new[k] for k in old if k != 'sourceBindings')
# Batch exact-source objects; do not read operator working files or credentials.
paths = list(new['sourceBindings'])
batch = subprocess.run(
    ['git', 'cat-file', '--batch'], cwd=repo,
    input=''.join(f'{head}:{p}\n' for p in paths).encode(), stdout=subprocess.PIPE, check=True).stdout
offset = 0
for path in paths:
    end = batch.index(b'\n', offset)
    oid, kind, length = batch[offset:end].decode().split()
    assert kind == 'blob'
    offset = end + 1
    data = batch[offset:offset + int(length)]
    offset += int(length) + 1
    assert hashlib.sha256(data).hexdigest() == new['sourceBindings'][path], path

carried = {}
for path in ['rora-frontend', 'rora-admin-portal', 'backend-logic/scripts/sql',
             'backend-logic/shared/stagedMediaUpload.js',
             'backend-logic/roraArch/contracts/accountDeletion.js',
             'backend-logic/verseArch/verseModel.js']:
    a = git('rev-parse', f'{base}:{path}').decode().strip()
    b = git('rev-parse', f'{head}:{path}').decode().strip()
    assert a == b
    carried[path] = b
locks = ['package-lock.json', 'backend-logic/package-lock.json']
assert all(git('show', f'{base}:{p}') == git('show', f'{head}:{p}') for p in locks)
print(json.dumps({'source': head, 'base': base, 'changedFiles': changed,
                  'executableChange': 'backend-logic/verseArch/verseService.js: isCursorTimestamp and decoder call only',
                  'snapshotBlobsVerified': count, 'legalBindingsVerified': len(paths),
                  'legalBindingsChanged': binding_changes, 'activationAllowed': False,
                  'unchangedObjects': carried, 'dependencyLocksEqual': locks}, indent=2))
