from pathlib import Path
import subprocess, json, hashlib, datetime

ROOT = Path('/Users/josh/Projects/rora-ios-feed2-server-8026')
EVIDENCE = Path(__file__).resolve().parent
source = json.loads((EVIDENCE / 'source-input.json').read_text())
fetched = {x['sha']: x for x in json.loads(Path('/tmp/rora-fb2-server-blobs.json').read_text())}

def git(*args, data=None):
    return subprocess.check_output(['git', '-C', str(ROOT), *args], input=data)

assert git('rev-parse', 'HEAD').decode().strip() == 'fda3262a7a64dbc00c31d2a95097dd8f0ef8313e'
assert not git('status', '--porcelain').strip()
for f in source['files']:
    path = ROOT / f['filename']
    assert f['status'] in ['added', 'modified'], f
    raw = fetched[f['sha']]['content'].encode() if f['sha'] in fetched else git('cat-file', 'blob', f['sha'])
    assert hashlib.sha1(b'blob ' + str(len(raw)).encode() + b'\0' + raw).hexdigest() == f['sha'], f['filename']
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(raw)
git('add', '--', *[f['filename'] for f in source['files']])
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
        if sha == source['R']:
            found = raw
            git('hash-object', '-t', 'commit', '-w', '--stdin', data=raw)
            git('update-ref', 'HEAD', sha)
            break
    if found:
        break
assert found, 'Original commit byte identity not found'
assert not git('status', '--porcelain').strip()
subtrees = {p: git('rev-parse', 'HEAD:' + p).decode().strip() for p in ['rora-frontend', 'backend-logic', 'shared']}
assert subtrees == {'rora-frontend': '4493a003a99c71e7daee9fca2c9f3501614e26f2', 'backend-logic': '326959d9a5332708882c7911f99c32c0c2baed4c', 'shared': '64235057cdc99745551156ce12008f5965279bf2'}
files = git('ls-files', '-z').count(b'\0')
assert files > 13433, files
runtime = [f['filename'] for f in source['files'] if not f['filename'].startswith('docs/')]
receipt = {'R': source['R'], 'root': tree, 'subtrees': subtrees, 'trackedFiles': files, 'changedFilesFromR9': len(source['files']), 'runtimeDelta': runtime, 'fetchedMissingBlobs': len(fetched), 'originalCommitBytesVerified': True, 'worktree': str(ROOT), 'trackedClean': True, 'handoffPublication': source['publication']}
(EVIDENCE / 'exact-source.json').write_text(json.dumps(receipt, indent=2) + '\n')
print(json.dumps(receipt, indent=2))
