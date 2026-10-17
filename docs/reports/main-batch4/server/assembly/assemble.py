"""MAIN-B4 combined R assembly (modeled on R12 feed-batch3-release-evidence/assemble.py).

Builds R's tree in an isolated Git index from exact reviewed inputs:
  S (server-complete #227, iMac PASS #224/#222)  -> base tree, backend/shared lineage
  C (client-review PASS #216/#218)               -> rora-frontend/src|tests, android docs, ledger
  I (ios-complete #169, ios-review PASS #173)    -> ios docs (evidence only, no native code)
shared/legal/release.json is merged by path; docs/reports/main-batch4/index.md by role section.
python3 assemble.py <repo> <outDir> [extrasDir]   (extrasDir: authored files at repo paths)
Prints the tree; never commits, pushes, builds or touches production.
"""
import hashlib, json, os, subprocess, sys
from pathlib import Path

repo, out = Path(sys.argv[1]), Path(sys.argv[2])
extras = Path(sys.argv[3]) if len(sys.argv) > 3 else None
out.mkdir(parents=True, exist_ok=True)
R12 = '8de78a8b100e91055ed02401c9864bdb53af21c2'
S = 'fef172f42501240bb73fd2f577df0f1450ca0a17'
C = 'd529d1e99202924b259e8be98adcc00798ffc015'
I = 'd98701fe06de43f4d56baabf79e9126cd99de809'
LEGAL, INDEX = 'shared/legal/release.json', 'docs/reports/main-batch4/index.md'
env = {**os.environ, 'GIT_INDEX_FILE': str(out / ('final.index' if extras else 'code.index'))}

def g(*args, input=None):
    return subprocess.check_output(['git', *args], cwd=repo, env=env, input=input)
def at(ref, path): return g('rev-parse', f'{ref}:{path}').decode().strip()
def show(ref, path): return g('show', f'{ref}:{path}')
def blob(data): return g('hash-object', '-w', '--stdin', input=data).decode().strip()
def put(path, sha, mode='100644'): g('update-index', '--add', '--cacheinfo', mode, sha, path)
def delta(ref):
    rows = []
    for line in g('diff', '--no-renames', '--no-abbrev', '--raw', R12, ref).decode().splitlines():
        meta, path = line.split('\t', 1)
        _, new_mode, _, sha, status = meta[1:].split()
        assert status in ('A', 'M'), (ref, status, path)
        rows.append((path, new_mode, sha))
    return rows

for ref in (S, C, I):
    assert g('merge-base', '--is-ancestor', R12, ref) == b''  # raises if not an ancestor

g('read-tree', S)
s_paths = {p for p, _, _ in delta(S)}
owners = {}
for ref, allowed in ((C, ('rora-frontend/src/', 'rora-frontend/tests/', 'docs/reports/main-batch4/android/',
                          'docs/reports/main-batch4/ledger.md')),
                     (I, ('docs/reports/main-batch4/ios/',))):
    for path, mode, sha in delta(ref):
        if path in (LEGAL, INDEX):
            continue
        assert path.startswith(allowed), (ref, path)
        assert path not in s_paths and path not in owners, path
        owners[path] = ref
        put(path, sha, mode)

# Legal bindings by path: server file plus the client's changed/added bindings.
original, client, merged = (json.loads(show(ref, LEGAL)) for ref in (R12, C, S))
for m in (client, merged):
    assert m.keys() == original.keys()
    assert all(m[k] == original[k] for k in m if k != 'sourceBindings')
    assert set(original['sourceBindings']) <= set(m['sourceBindings'])
client_bindings = sorted(p for p, v in client['sourceBindings'].items() if original['sourceBindings'].get(p) != v)
server_bindings = sorted(p for p, v in merged['sourceBindings'].items() if original['sourceBindings'].get(p) != v)
assert not set(client_bindings) & set(server_bindings)
assert all(p.startswith('rora-frontend/') for p in client_bindings)
for p in client_bindings:
    merged['sourceBindings'][p] = client['sourceBindings'][p]
assert merged['activationAllowed'] is False
legal_raw = (json.dumps(merged, indent=2) + '\n').encode()
legal_blob = blob(legal_raw)
put(LEGAL, legal_blob)

# Living index: one section per role, each from its own branch, plus assembly.
def body(ref, marker):
    text = show(ref, INDEX).decode()
    assert marker in text, (ref, marker)
    return text[text.index(marker):].rstrip() + '\n'
assembly_section = (
    '## Combined R assembly\n\n'
    f'R is the assembly commit on `server/main-batch4-r` whose parents are S `{S}`, C `{C}` and I `{I}`, '
    'all descendants of R12 `8de78a8b100e91055ed02401c9864bdb53af21c2`. Compatibility backend B '
    '`69ff67d5e549fdcd4e78bbc34925eae7922d931d` (branch `server/main-batch4-b`, root '
    '`1c65dbbad9863ca86e6949b299e82c645806292a`) is an API-only release step and rollback target, never a build source. '
    '[Release proposal](server/release-proposal.md), [assembly script](server/assembly/assemble.py). '
    'Phones build exactly R; the 50 MB client gate stays closed in R.\n\n')
index_text = ('# Main Batch 4 — living context index\n\n' + assembly_section + body(S, '## Server') + '\n'
              + body(C, '## Android checkpoint') + '\n' + body(I, '## iMac checkpoint'))
put(INDEX, blob(index_text.encode()))

added = []
if extras:
    for f in sorted(p for p in extras.rglob('*') if p.is_file()):
        rel = str(f.relative_to(extras))
        assert rel.startswith('docs/reports/main-batch4/server/') and rel not in s_paths and rel not in owners, rel
        put(rel, blob(f.read_bytes()))
        added.append(rel)

tree = g('write-tree').decode().strip()

# Tree integrity: every runtime tree is exactly its owner's reviewed tree.
assert at(tree, 'backend-logic') == at(S, 'backend-logic')
assert at(tree, 'rora-frontend') == at(C, 'rora-frontend')
assert g('diff', '--name-only', S, tree, '--', 'shared').decode().splitlines() == [LEGAL]
for name in g('ls-tree', '--name-only', R12).decode().splitlines():
    if name not in ('backend-logic', 'rora-frontend', 'shared', 'docs'):
        assert at(tree, name) == at(R12, name), name
for p in ('package.json', 'package-lock.json', 'vercel.json', 'capacitor.config.ts', 'android', 'ios'):
    assert at(tree, f'rora-frontend/{p}') == at(R12, f'rora-frontend/{p}'), p
for p in ('package.json', 'package-lock.json'):
    assert at(tree, f'backend-logic/{p}') == at(R12, f'backend-logic/{p}'), p
gate = show(tree, 'rora-frontend/src/main/messages/lib/attachmentRelease.js').decode()
assert 'MESSAGE_ATTACHMENT_RELEASE = Object.freeze({ enabled: false, receipt: null })' in gate
for p, v in merged['sourceBindings'].items():
    assert hashlib.sha256(show(tree, p)).hexdigest() == v, p
for path, owner in owners.items():
    assert at(tree, path) == at(owner, path), path
for path in s_paths - {LEGAL, INDEX}:
    assert at(tree, path) == at(S, path), path

record = {
    'R12': R12, 'S': S, 'C': C, 'I': I, 'tree': tree,
    'trees': {t: at(tree, t) for t in ('backend-logic', 'rora-frontend', 'shared', 'infra', 'docs')},
    'legal': {'bindings': len(merged['sourceBindings']), 'activationAllowed': merged['activationAllowed'],
              'clientBindings': client_bindings, 'serverBindingsChanged': len(server_bindings),
              'blob': legal_blob, 'sha256': hashlib.sha256(legal_raw).hexdigest()},
    'overlaid': {'client': sum(1 for o in owners.values() if o == C), 'ios': sum(1 for o in owners.values() if o == I)},
    'authored': added, 'attachmentGate': 'enabled:false',
}
(out / ('assembly-final.json' if extras else 'assembly-code.json')).write_text(json.dumps(record, indent=2) + '\n')
print(json.dumps(record, indent=2))
