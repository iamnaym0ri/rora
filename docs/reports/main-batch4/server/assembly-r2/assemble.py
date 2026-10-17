"""MAIN-B4 fix-round combined R2 assembly (same method as ../assembly/assemble.py for R).

Base: server/main-batch4-r head 23085ed8 (= deployed R 2ccb0ec0 + final-report.md).
Applies, in an isolated Git index, each reviewed input's delta from the input already in R:
  S: fef172f4 -> 564c78ca (server-complete #273, iMac PASS #270)   backend tests + server docs
  C: d529d1e9 -> e18aadd4 (iMac PASS #263, republished #274)      rora-frontend/src + android docs + ledger
  I: d98701fe -> 742fe44d (ios-complete #249, server PASS #254)   rora-frontend/ios + ios docs
shared/legal/release.json is merged by path; docs/reports/main-batch4/index.md by role section.
python3 assemble.py <repo> <outDir> [extrasDir]. Prints the tree; never commits, pushes or deploys.
"""
import hashlib, json, os, subprocess, sys
from pathlib import Path

repo, out = Path(sys.argv[1]), Path(sys.argv[2])
extras = Path(sys.argv[3]) if len(sys.argv) > 3 else None
out.mkdir(parents=True, exist_ok=True)
BASE = '23085ed82d303c1170f96badc84897a99d9be308'
R1 = '2ccb0ec0f318e30c5ca9b978b9798bef0f06ac49'
INPUTS = {  # role: (in R, new)
    'S': ('fef172f42501240bb73fd2f577df0f1450ca0a17', '564c78cad0780c46b1500b8c645214884aeb73e4'),
    'C': ('d529d1e99202924b259e8be98adcc00798ffc015', 'e18aadd417caed04f48f45f4c3b0761b37c9a2e9'),
    'I': ('d98701fe06de43f4d56baabf79e9126cd99de809', '742fe44dfbf6f4d6144a8870ef4cefb913f185cf'),
}
ALLOWED = {
    'S': ('backend-logic/tests/', 'docs/reports/main-batch4/server/', 'docs/reports/main-batch4/contracts.md'),
    'C': ('rora-frontend/src/', 'docs/reports/main-batch4/android/', 'docs/reports/main-batch4/ledger.md'),
    'I': ('rora-frontend/ios/', 'docs/reports/main-batch4/ios/'),
}
LEGAL, INDEX = 'shared/legal/release.json', 'docs/reports/main-batch4/index.md'
env = {**os.environ, 'GIT_INDEX_FILE': str(out / ('final.index' if extras else 'code.index'))}

def g(*args, input=None):
    return subprocess.check_output(['git', *args], cwd=repo, env=env, input=input)
def at(ref, path): return g('rev-parse', f'{ref}:{path}').decode().strip()
def show(ref, path): return g('show', f'{ref}:{path}')
def blob(data): return g('hash-object', '-w', '--stdin', input=data).decode().strip()
def put(path, sha, mode='100644'): g('update-index', '--add', '--cacheinfo', mode, sha, path)
def delta(a, b):
    rows = []
    for line in g('diff', '--no-renames', '--no-abbrev', '--raw', a, b).decode().splitlines():
        meta, path = line.split('\t', 1)
        _, new_mode, _, sha, status = meta[1:].split()
        assert status in ('A', 'M'), (a, b, status, path)
        rows.append((path, new_mode, sha))
    return rows

assert g('merge-base', '--is-ancestor', R1, BASE) == b''
for old, new in INPUTS.values():
    assert g('merge-base', '--is-ancestor', old, new) == b''
    assert g('merge-base', '--is-ancestor', old, R1) == b''

g('read-tree', BASE)
owners = {}
for role, (old, new) in INPUTS.items():
    for path, mode, sha in delta(old, new):
        if path in (LEGAL, INDEX):
            continue
        assert path.startswith(ALLOWED[role]), (role, path)
        assert path not in owners, path
        owners[path] = new
        put(path, sha, mode)

# Legal bindings by path: R's merged file plus each input's changed bindings.
base_legal = json.loads(show(BASE, LEGAL))
merged = json.loads(show(BASE, LEGAL))
changed = {}
for role, (old, new) in INPUTS.items():
    a, b = json.loads(show(old, LEGAL)), json.loads(show(new, LEGAL))
    assert a.keys() == b.keys() and all(a[k] == b[k] for k in a if k != 'sourceBindings'), role
    diff = {p: v for p, v in b['sourceBindings'].items() if a['sourceBindings'].get(p) != v}
    assert not set(a['sourceBindings']) - set(b['sourceBindings']), role
    assert not set(diff) & set(changed), role
    assert all(p.startswith({'S': ('backend-logic/', 'shared/'), 'C': ('rora-frontend/src/',), 'I': ('rora-frontend/ios/',)}[role]) for p in diff), role
    changed.update(diff)
    merged['sourceBindings'].update(diff)
assert all(merged[k] == base_legal[k] for k in merged if k != 'sourceBindings')
assert merged['activationAllowed'] is False
legal_raw = (json.dumps(merged, indent=2) + '\n').encode()
legal_blob = blob(legal_raw)
put(LEGAL, legal_blob)

def body(ref, marker):
    text = show(ref, INDEX).decode()
    assert marker in text, (ref, marker)
    return text[text.index(marker):].rstrip() + '\n'
assembly = ('## Combined R2 assembly (fix round)\n\n'
            'R2 is the assembly commit on `server/main-batch4-r` whose parents are the R branch head `23085ed8` '
            '(deployed R `2ccb0ec0` + final report), S `564c78ca`, C `e18aadd4` and I `742fe44d`. '
            'Backend runtime equals deployed R (only a test fixture differs). The 50 MB client gate is OPEN in R2; '
            'C-8.3 P2–P5 must be met before phone installs. [Release proposal R2](server/release-proposal-r2.md), '
            '[assembly script](server/assembly-r2/assemble.py). Previous combined R: `2ccb0ec0` ([proposal](server/release-proposal.md)).\n\n')
index_text = ('# Main Batch 4 — living context index\n\n' + assembly
              + body(INPUTS['S'][1], '## Server') + '\n'
              + body(INPUTS['C'][1], '## Android checkpoint') + '\n'
              + body(INPUTS['I'][1], '## iMac checkpoint'))
put(INDEX, blob(index_text.encode()))

authored = []
if extras:
    for f in sorted(p for p in extras.rglob('*') if p.is_file()):
        rel = str(f.relative_to(extras))
        assert rel.startswith('docs/reports/main-batch4/server/'), rel
        put(rel, blob(f.read_bytes()))
        authored.append(rel)

tree = g('write-tree').decode().strip()
S2, C2, I2 = INPUTS['S'][1], INPUTS['C'][1], INPUTS['I'][1]
assert at(tree, 'backend-logic') == at(S2, 'backend-logic')
assert g('diff', '--name-only', R1, tree, '--', 'backend-logic').decode().splitlines() == ['backend-logic/tests/mainBatch4JoinedFeed.test.mjs']
assert at(tree, 'rora-frontend/src') == at(C2, 'rora-frontend/src')
assert at(tree, 'rora-frontend/ios') == at(I2, 'rora-frontend/ios')
assert g('diff', '--name-only', R1, tree, '--', 'rora-frontend').decode().splitlines() == sorted(
    p for p in owners if p.startswith('rora-frontend/'))
assert g('diff', '--name-only', R1, tree, '--', 'shared').decode().splitlines() == ([LEGAL] if changed else [])
for name in g('ls-tree', '--name-only', R1).decode().splitlines():
    if name not in ('backend-logic', 'rora-frontend', 'shared', 'docs'):
        assert at(tree, name) == at(R1, name), name
for p in ('package.json', 'package-lock.json', 'vercel.json', 'capacitor.config.ts', 'android'):
    assert at(tree, f'rora-frontend/{p}') == at(R1, f'rora-frontend/{p}'), p
gate = show(tree, 'rora-frontend/src/main/messages/lib/attachmentRelease.js').decode()
assert 'enabled: true' in gate and 'MESSAGE_ATTACHMENT_BYTES = 50_000_000' in gate
for p, v in merged['sourceBindings'].items():
    assert hashlib.sha256(show(tree, p)).hexdigest() == v, p
for path, owner in owners.items():
    if path not in authored:
        assert at(tree, path) == at(owner, path), path

record = {'base': BASE, 'R1': R1, 'inputs': INPUTS, 'tree': tree,
          'trees': {t: at(tree, t) for t in ('backend-logic', 'rora-frontend', 'shared', 'infra', 'embed-worker', 'docs')},
          'legal': {'bindings': len(merged['sourceBindings']), 'changedBindings': sorted(changed),
                    'activationAllowed': merged['activationAllowed'], 'blob': legal_blob},
          'overlaid': len(owners), 'authored': authored, 'attachmentGate': 'enabled:true'}
(out / ('assembly-final.json' if extras else 'assembly-code.json')).write_text(json.dumps(record, indent=2) + '\n')
print(json.dumps(record, indent=2))
