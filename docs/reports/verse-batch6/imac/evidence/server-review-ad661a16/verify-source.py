"""Bounded review: verify Git blobs and prepare a disposable, exact-source test tree."""
from pathlib import Path
import hashlib
import io
import json
import subprocess
import tarfile

ROOT = Path(__file__).resolve().parents[6]
E = Path(__file__).resolve().parent
BASE = 'c9963f5161304e60a89c52dc2b8de4c6da66cfdc'
MID = '889bf5c2573bcab999e3c70f21170364c89ceacb'
HEAD = 'ad661a16398d68ed4161e6e840d2ce7a45274da5'
CLIENT = 'd7e98c0f211e3d6c990a24d26839b273c3a8a605'
PRODUCT = '106f865e7eff49d7319978dfdf5dffe606ac7715'
S = ROOT / '.b6-builds/server-review-ad661a16'

def git(*args):
    return subprocess.check_output(['git', *args], cwd=ROOT)

def show(rev, path):
    return git('show', f'{rev}:{path}')

def diff(a, b, path='.'):
    return git('diff', '--name-only', a, b, '--', path).decode().splitlines()

def values(a, b, path=''):
    if isinstance(a, dict) and isinstance(b, dict):
        assert a.keys() == b.keys(), path
        return sum((values(a[k], b[k], path+'/'+k) for k in a), [])
    if isinstance(a, list) and isinstance(b, list):
        assert len(a) == len(b), path
        return sum((values(x, y, path+'/'+str(i)) for i,(x,y) in enumerate(zip(a,b))), [])
    return [] if a == b else [{'path':path,'before':a,'after':b}]

assert git('rev-parse','origin/server/verse-b6').decode().strip() == HEAD
changed = diff(BASE, HEAD)
assert len(changed) == 7
assert all(p.startswith('docs/') or p in [
    'backend-logic/tests/commandPanelFreeze/README.md',
    'backend-logic/tests/commandPanelFreeze/frozen/command-inventory.json',
    'backend-logic/tests/commandPanelFreeze/frozen/intent-surface.json'] for p in changed)
assert all(p.startswith('docs/') for p in diff(BASE, MID))
assert not diff(PRODUCT, CLIENT, 'rora-frontend')
for tree in ['shared','rora-frontend','rora-admin-portal']:
    assert git('rev-parse',BASE+':'+tree) == git('rev-parse',HEAD+':'+tree)

json_changes = {}
for name in ['command-inventory.json','intent-surface.json']:
    p = 'backend-logic/tests/commandPanelFreeze/frozen/'+name
    a,b = [json.loads(show(rev,p)) for rev in [BASE,HEAD]]
    changes = values(a,b)
    if name == 'command-inventory.json':
        assert len(changes) == 8
        for c in changes:
            assert c['path'].endswith('/handlerBodyHash')
            c['command'] = b['commands'][int(c['path'].split('/')[2])]['id']
        assert {c['command'] for c in changes} == {'reader:'+x for x in [
            'add-reference','edit-curator','edit-profile','feature-work',
            'new-work','open-curator','open-references','share-archive']}
    else:
        assert len(changes) == 2
    json_changes[name] = changes
assert sum(len(v) for v in json_changes.values()) == 10
for changes in json_changes.values():
    for c in changes:
        expected = (648,876) if c['path'].endswith('/bodyChars') else ('e77ceb17a960d789','4ab9f5d8fdc5f65d')
        assert (c['before'],c['after']) == expected

artifacts = {}
for path,expected in [
 ('docs/reports/verse-batch6/server/set13-2026-10-21.md','298eb8e81386799a74388f20d1ca2264dd15fc19ab3608980d74796a45e7be88'),
 ('backend-logic/tests/commandPanelFreeze/README.md','f11cb71c1c6280b541aa41bc7ec36a9e3467a1f7a7e15eec0bca1f507262ade3')]:
    digest=hashlib.sha256(show(HEAD,path)).hexdigest()
    assert digest == expected
    artifacts[path]=digest
for path,name in [
 ('docs/reports/verse-batch6/contracts.md','received-contracts.md'),
 ('docs/reports/verse-batch6/server/set12-2026-10-21.md','received-set12.md'),
 ('docs/reports/verse-batch6/server/set13-2026-10-21.md','received-set13.md'),
 ('backend-logic/tests/commandPanelFreeze/README.md','received-freeze-readme.md')]:
    (E/name).write_bytes(show(HEAD,path))
(E/'source-delta.diff').write_bytes(git('diff',BASE,HEAD))

assert not S.exists(), 'Do not overwrite an earlier review snapshot'
S.mkdir(parents=True)
counts = {}
for rev,paths in [(HEAD,['backend-logic','shared','package.json','package-lock.json']),
                  (CLIENT,['rora-frontend/src','rora-frontend/package.json'])]:
    raw=git('archive',rev,*paths)
    with tarfile.open(fileobj=io.BytesIO(raw)) as archive:
        assert all(not m.name.startswith('/') and '..' not in Path(m.name).parts for m in archive.getmembers())
        archive.extractall(S)
    count=0
    for entry in git('ls-tree','-rz',rev,'--',*paths).split(b'\0'):
        if not entry: continue
        meta,path=entry.split(b'\t',1)
        mode,kind,oid=meta.decode().split()
        if kind != 'blob': continue
        data=(S/path.decode()).read_bytes()
        actual=hashlib.sha1(b'blob '+str(len(data)).encode()+b'\0'+data).hexdigest()
        assert actual == oid, path
        count+=1
    counts[rev]=count
deps=ROOT/'.b6-builds/server-review-a8c3ee5a/backend-logic/node_modules'
assert deps.is_dir()
assert show(HEAD,'backend-logic/package-lock.json') == show('a8c3ee5a','backend-logic/package-lock.json')
(S/'node_modules').symlink_to(deps)
(S/'backend-logic/node_modules').symlink_to(deps)
receipt={'base':BASE,'docs_correction':MID,'head':HEAD,'client':CLIENT,'client_product':PRODUCT,
         'changed_files':changed,'product_unchanged':True,'client_publication_equal':True,
         'freeze_value_changes':json_changes,'artifacts':artifacts,'snapshot_blobs':counts,
         'snapshot':str(S),'dependencies':'existing exact-lock backend dependencies; no install',
         'phone_or_production_access':False}
(E/'source-verification.json').write_text(json.dumps(receipt,indent=2)+'\n')
print(json.dumps({'changed_files':len(changed),'freeze_values':10,'snapshot_blobs':counts,'snapshot':str(S)}))
