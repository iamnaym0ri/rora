from pathlib import Path
import subprocess, json, hashlib, datetime, base64

ROOT = Path('/Users/josh/Projects/rora-ios-service-error-c2')
EVIDENCE = Path(__file__).resolve().parent
source = json.loads(Path('/tmp/rora-service-client-correction-source.json').read_text())

def git(*args, data=None):
    return subprocess.check_output(['git', '-C', str(ROOT), *args], input=data)

assert git('rev-parse', 'HEAD').decode().strip() == 'ea5721e1b3aaecff3635caa450956699022a62ca'
changed = git('diff', '--name-only', 'HEAD', '-z').decode().split('\0')
assert set(filter(None, changed)) <= {f['filename'] for f in source['files']}
for f in source['files']:
    path = ROOT / f['filename']
    if f['status'] == 'removed':
        path.unlink(missing_ok=True)
        continue
    assert f['status'] in ['added', 'modified'], f
    cached = Path('/tmp/rora-service-client-correction-blobs') / (f['sha'] + '.json')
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
        if sha == source['C']:
            found = raw
            git('hash-object', '-t', 'commit', '-w', '--stdin', data=raw)
            git('update-ref', 'HEAD', sha)
            break
    if found:
        break
assert found, 'Original commit byte identity not found'
assert not git('status', '--porcelain').strip()
subtrees = {p: git('rev-parse', 'HEAD:' + p).decode().strip() for p in ['rora-frontend', 'backend-logic', 'rora-admin-portal', 'shared']}
assert subtrees['rora-frontend'] == '38442242462792024c7bb8e670c8ff9c7df1c4f0'
assert subtrees['backend-logic'] == 'c465ff15d117db7ffdea2b479044f6c2019c3a27'
assert subtrees['shared'] == '45525f385484a8c92e41b852c1bdae41fa8f465c'
receipt = {'source': source['C'], 'root': tree, 'subtrees': subtrees, 'trackedFiles': git('ls-files', '-z').count(b'\0'), 'changedFilesFromClientBase': len(source['files']), 'runtimeDelta': [f['filename'] for f in source['files'] if not f['filename'].startswith('docs/')], 'originalCommitBytesVerified': True, 'worktree': str(ROOT), 'trackedClean': True, 'handoffPublication': source['publication']}
(EVIDENCE / 'exact-source.json').write_text(json.dumps(receipt, indent=2) + '\n')
print(json.dumps(receipt, indent=2))
