"""Read-only Git-blob comparison for the authorized bindings-only fold."""
import hashlib
import json
from pathlib import Path
import subprocess

SOURCE = 'f780f221500516b4c7db4c17cddd54571fcb6f88'
BASE = 'aeebc5afa3daec6372aacbb239c42231acce461e'
PEER = 'c1fcfd0755c133d79e3de3957e5f42ed979324ea'
MANIFEST = 'shared/legal/release.json'
REQUEST = 'docs/reports/platform-sweep-2026-10/android/legal-binding-request.json'
PREFIX = 'docs/reports/platform-sweep-2026-10/server/'
EXPECTED = {
    PREFIX + 'release-2-2-5-author-parity-bindings.md': 'ac806fdc242e80df6b7d2ed2d588c0244f6bc2ac24800423136e03b79ee2683b',
    PREFIX + 'context.md': '2fd0a5fe56cd69173078da211f7e63d77f5644aad7703091094684eef1e336fc',
    PREFIX + 'evidence/release-2-2-5-author-parity-bindings/inputs.json': 'dd0123971ebbbb780b2d2eb86627de8fd96b773828b42a5c37e14887643c3cd6',
    PREFIX + 'evidence/release-2-2-5-author-parity-bindings/legal-proof.json': '064b6c74275a786a8e1afbb7c78161838e58ed13c430cd00bb85795d4b3296f6',
    MANIFEST: '910bfa22db1c3da480f24d445189a06f2414ed475a976626a417c17b743df908',
}

def git(*args):
    return subprocess.check_output(['git', *args], text=True).strip()

cat = subprocess.Popen(['git', 'cat-file', '--batch'], stdin=subprocess.PIPE,
                       stdout=subprocess.PIPE)

def blob(ref, path):
    assert Path(path).name not in {'parking.md', 'parking2.md', 'parking2.html', 'parking3.md'}
    cat.stdin.write((ref + ':' + path + '\n').encode())
    cat.stdin.flush()
    header = cat.stdout.readline().decode().split()
    assert len(header) == 3 and header[1] == 'blob', (ref, path, header)
    data = cat.stdout.read(int(header[2]))
    assert cat.stdout.read(1) == b'\n'
    return data

def sha(data):
    return hashlib.sha256(data).hexdigest()

try:
    for commit in (SOURCE, BASE, PEER):
        assert git('rev-parse', commit + '^{commit}') == commit
    subprocess.run(['git', 'merge-base', '--is-ancestor', BASE, SOURCE], check=True)
    changed = git('diff', '--name-only', BASE, SOURCE).splitlines()
    product_changed = [p for p in changed if not p.startswith(PREFIX)]
    assert product_changed == [MANIFEST], product_changed
    artifacts = []
    for path, expected in EXPECTED.items():
        actual = sha(blob(SOURCE, path))
        assert actual == expected, path
        artifacts.append({'path': path, 'sha256': actual, 'matches': True})
    peer_artifacts = json.loads(blob(SOURCE, PREFIX + 'evidence/release-2-2-5-author-parity-bindings/inputs.json'))['artifacts']
    assert len(peer_artifacts) == 8
    for item in peer_artifacts:
        assert sha(blob(PEER, item['path'])) == item['sha256'], item['path']
    old = json.loads(blob(BASE, MANIFEST))
    new = json.loads(blob(SOURCE, MANIFEST))
    request_bytes = blob(PEER, REQUEST)
    request = json.loads(request_bytes)
    before, after = old['sourceBindings'], new['sourceBindings']
    assert before.keys() == after.keys() and len(after) == 357
    assert {k: v for k, v in old.items() if k != 'sourceBindings'} == {
        k: v for k, v in new.items() if k != 'sourceBindings'}
    assert request['authorParity225']['inputReview'] == '9919994932a9a999b317a36265bf2ee59d479fb6'
    assert request['boundFilesFinal'] is True
    assert new['activationAllowed'] is False and request['activationAllowed'] is False
    mismatches = request['authorParity225']['mismatches']
    changed_bindings = {p for p in before if before[p] != after[p]}
    assert changed_bindings == set(mismatches) and len(changed_bindings) == 3
    values = []
    for path in sorted(changed_bindings):
        expected = mismatches[path]
        actual = sha(blob(PEER, path))
        assert before[path] == expected['current']
        assert after[path] == expected['required'] == actual
        values.append({'path': path, 'before': before[path], 'after': after[path],
                       'peerGitBlobSha256': actual, 'requestMatches': True})
    assert len(request['files']) == 25
    for path, entry in request['files'].items():
        assert sha(blob(PEER, path)) == entry['required'] == after[path], path
    composite_bad, server_bad, old_bad = [], [], []
    for path, expected in after.items():
        ref = PEER if path.startswith('rora-frontend/') else SOURCE
        actual = sha(blob(ref, path))
        if actual != expected:
            composite_bad.append(path)
        if actual != before[path]:
            old_bad.append(path)
        if sha(blob(SOURCE, path)) != expected:
            server_bad.append(path)
    assert not composite_bad, composite_bad
    assert set(old_bad) == changed_bindings, old_bad
    assert len(server_bad) == 12 and all(p.startswith('rora-frontend/') for p in server_bad)
    guards = ['rora-frontend/vercel.json', 'rora-landing/vercel.json', 'rora-waitlist/vercel.json']
    for path in guards:
        assert json.loads(blob(SOURCE, path))['git']['deploymentEnabled'] is False
        assert json.loads(Path(path).read_text())['git']['deploymentEnabled'] is False
    result = {
        'execution': 'imac-mw39uc8s-a74ky', 'source': SOURCE, 'reviewedBase': BASE,
        'peer': PEER, 'carriedBackendPass': 2036, 'carriedBindingPass': 2041,
        'artifacts': artifacts, 'peerArtifactHashesVerified': peer_artifacts,
        'requestPath': REQUEST, 'requestSha256': sha(request_bytes),
        'onlyChangedProductPath': product_changed, 'changedBindings': values,
        'unchangedBindings': 354, 'totalBindings': 357, 'metadataUnchanged': True,
        'activationAllowed': False, 'requestedPeerHashesVerified': 25,
        'compositeGitHashesVerified': 357, 'oldManifestNegativePaths': old_bad,
        'serverOnlyMismatchPaths': server_bad, 'serverOnlyServerMismatches': 0,
        'deployGuardsFalse': guards, 'sourceDiffPaths': changed,
        'proofScope': 'Git-blob SHA256 and manifest comparison only; no product behavior or legal readiness claim.',
        'hostedCiRequiredForThisFold': False,
        'combinedClientAndReleaseEachRequireAllGreen': True,
        'testsBuildsInstallsCiReruns': 0,
    }
    Path(__file__).with_name('hash-verification.json').write_text(json.dumps(result, indent=2) + '\n')
    print('PASS: 5 input artifacts; exactly 3 requested changes; 354 bindings/metadata unchanged; '
          '25 requested and 357 composite Git hashes exact; old-manifest negative exactly 3; '
          '12 server-only client mismatches, zero server mismatches; activation false; 3 guards false.')
finally:
    cat.stdin.close()
    cat.wait()
