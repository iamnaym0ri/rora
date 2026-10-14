from pathlib import Path
import subprocess, json, hashlib, datetime

ROOT = Path('/Users/josh/Projects/rora-ios-service-r11')
EVIDENCE = Path(__file__).resolve().parent
source = json.loads((EVIDENCE / 'source-input.json').read_text())
fetched = {p.stem: json.loads(p.read_text()) for p in Path('/tmp/rora-r11-blobs').glob('*.json')}

def git(*args, data=None):
    return subprocess.check_output(['git', '-C', str(ROOT), *args], input=data)

assert git('rev-parse', 'HEAD').decode().strip() == '661e7e18fcdbefe510989743f874a9d2d2e8748c'
assert not git('status', '--porcelain').strip()
for f in source['files']:
    path = ROOT / f['filename']
    assert f['status'] in ['added', 'modified'], f
    raw = fetched[f['sha']]['content'].encode() if f['sha'] in fetched else subprocess.check_output(['git', '-C', json.loads(Path('/tmp/rora-r11-local-blobs.json').read_text())[f['sha']], 'cat-file', 'blob', f['sha']])
    assert hashlib.sha1(b'blob ' + str(len(raw)).encode() + b'\0' + raw).hexdigest() == f['sha'], f['filename']
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(raw)
git('add', '-f', '--', *[f['filename'] for f in source['files']])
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
assert subtrees == {'rora-frontend': '38442242462792024c7bb8e670c8ff9c7df1c4f0', 'backend-logic': '9c70636bf7c0d085f64228a4f7fd88644d1546a1', 'shared': '312f7289de256b96a81c5c973a8823ede32a132b'}
files = git('ls-files', '-z').count(b'\0')
assert files == 13628, files
runtime = [f['filename'] for f in source['files'] if not f['filename'].startswith('docs/')]
receipt = {'R': source['R'], 'root': tree, 'subtrees': subtrees, 'trackedFiles': files, 'changedFilesFromR10': len(source['files']), 'runtimeDelta': runtime, 'fetchedMissingBlobs': len(fetched), 'originalCommitBytesVerified': True, 'worktree': str(ROOT), 'trackedClean': True, 'handoffPublication': source['publication']}
(EVIDENCE / 'exact-source.json').write_text(json.dumps(receipt, indent=2) + '\n')
print(json.dumps(receipt, indent=2))
