from pathlib import Path
import subprocess, json, hashlib, datetime, base64

ROOT = Path('/Users/josh/Projects/rora-ios-admin-f22')
EVIDENCE = Path(__file__).resolve().parent
source = json.loads(Path('/tmp/rora-admin-source-input.json').read_text())

def git(*args, data=None):
    return subprocess.check_output(['git', '-C', str(ROOT), *args], input=data)

assert git('rev-parse', 'HEAD').decode().strip() == '661e7e18fcdbefe510989743f874a9d2d2e8748c'
changed = git('diff', '--name-only', 'HEAD', '-z').decode().split('\0')
assert set(filter(None, changed)) <= {f['filename'] for f in source['files']}
for f in source['files']:
    path = ROOT / f['filename']
    if f['status'] == 'removed':
        path.unlink(missing_ok=True)
        continue
    assert f['status'] in ['added', 'modified'], f
    cached = Path('/tmp/rora-admin-blobs') / (f['sha'] + '.json')
    if cached.exists():
        blob = json.loads(cached.read_text())
        raw = base64.b64decode(blob['content']) if blob.get('encoding') == 'base64' else blob['content'].encode()
    else:
        raw = git('cat-file', 'blob', f['sha'])
    assert hashlib.sha1(b'blob ' + str(len(raw)).encode() + b'\0' + raw).hexdigest() == f['sha'], f['filename']
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(raw)
for f in source['files']:
    if f['status'] == 'removed':
        git('update-index', '--force-remove', '--', f['filename'])
git('add', '-f', '--', *[f['filename'] for f in source['files'] if f['status'] != 'removed'])
tree = git('write-tree').decode().strip()
assert tree == source['commit']['tree']['sha'], tree
commit = source['commit']
prefix = 'tree ' + tree + '\n' + ''.join('parent ' + p['sha'] + '\n' for p in commit['parents'])
offsets = [f'{sign}{hour:02}{minute:02}' for sign in ['-', '+'] for hour in range(15) for minute in [0, 15, 30, 45]]
found = None
for off in offsets:
    identities = ''.join(role + ' ' + commit[role]['name'] + ' <' + commit[role]['email'] + '> ' + str(int(datetime.datetime.fromisoformat(commit[role]['date'].replace('Z', '+00:00')).timestamp())) + ' ' + off + '\n' for role in ['author', 'committer'])
    for tail in ['', '\n']:
        raw = (prefix + identities + '\n' + commit['message'] + tail).encode()
        sha = hashlib.sha1(b'commit ' + str(len(raw)).encode() + b'\0' + raw).hexdigest()
        if sha == source['S']:
            found = raw
            git('hash-object', '-t', 'commit', '-w', '--stdin', data=raw)
            git('update-ref', 'HEAD', sha)
            break
    if found:
        break
assert found, 'Original commit byte identity not found'
assert not git('status', '--porcelain').strip()
subtrees = {p: git('rev-parse', 'HEAD:' + p).decode().strip() for p in ['rora-frontend', 'backend-logic', 'rora-admin-portal', 'shared']}
assert subtrees['rora-frontend'] == '32c858bf4f11fb4092e96a252f2874f365a018aa'
assert subtrees['backend-logic'] == 'da9a664c47e72032a0527c313a517186cb59653a'
assert subtrees['rora-admin-portal'] == '792b9f5d65ad4635db27757533970df32ccd810e'
receipt = {'source': source['S'], 'root': tree, 'subtrees': subtrees, 'trackedFiles': git('ls-files', '-z').count(b'\0'), 'changedFilesFromR10': len(source['files']), 'runtimeDelta': [f['filename'] for f in source['files'] if not f['filename'].startswith('docs/')], 'originalCommitBytesVerified': True, 'worktree': str(ROOT), 'trackedClean': True, 'handoffPublication': '55d0fa6443ba111925f0fa3f69355ae56b49515d'}
(EVIDENCE / 'exact-source.json').write_text(json.dumps(receipt, indent=2) + '\n')
print(json.dumps(receipt, indent=2))
