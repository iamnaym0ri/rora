"""Read-only Git-blob comparison for the authorized bindings-only fold."""
import hashlib
import json
from pathlib import Path
import subprocess

SOURCE = 'aeebc5afa3daec6372aacbb239c42231acce461e'
BASE = 'c6294d6fa6cbcc7a521a6ee39af845fe4b9f746e'
PEER = 'add4e8a297130ef42773d9a73fb583143a5055a8'
MANIFEST = 'shared/legal/release.json'
REQUEST = 'docs/reports/platform-sweep-2026-10/android/legal-binding-request.json'
PREFIX = 'docs/reports/platform-sweep-2026-10/server/'
EXPECTED = {
    PREFIX + 'release-2-2-5-text-receipt-bindings.md': '0f10e3d16fd68e3fc8a01542dbd93a33abab781eb315e9f67d59c5a6214137a4',
    PREFIX + 'context.md': '3e0d2dd8441747266752919f3ddfd8f4d7378e7c22de41b856527fa81e02c4a5',
    PREFIX + 'evidence/release-2-2-5-text-receipt-bindings/inputs.json': '32adc60f931bed9d1ae564edb90c060d15776c382c572b57a6381df242ff0cf2',
    PREFIX + 'evidence/release-2-2-5-text-receipt-bindings/legal-proof.json': '39f2171ee000571826b23b8b96e9f1626866bdc55cdf82e00609717ad4a88ce3',
    MANIFEST: 'b518e4559c12b27fa59004e17f276fba081f7bc2a82aba01f0d172dc296aeb1d',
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
    old = json.loads(blob(BASE, MANIFEST))
    new = json.loads(blob(SOURCE, MANIFEST))
    request_bytes = blob(PEER, REQUEST)
    request = json.loads(request_bytes)
    before, after = old['sourceBindings'], new['sourceBindings']
    assert before.keys() == after.keys() and len(after) == 357
    assert {k: v for k, v in old.items() if k != 'sourceBindings'} == {
        k: v for k, v in new.items() if k != 'sourceBindings'}
    assert new['activationAllowed'] is False and request['activationAllowed'] is False
    mismatches = request['textReceipt225Consumer']['mismatches']
    changed_bindings = {p for p in before if before[p] != after[p]}
    assert changed_bindings == set(mismatches) and len(changed_bindings) == 4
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
        'execution': 'imac-mw359mne-z3heo', 'source': SOURCE, 'reviewedBase': BASE,
        'peer': PEER, 'carriedBackendPass': 2036, 'artifacts': artifacts,
        'requestPath': REQUEST, 'requestSha256': sha(request_bytes),
        'onlyChangedProductPath': product_changed, 'changedBindings': values,
        'unchangedBindings': 353, 'totalBindings': 357, 'metadataUnchanged': True,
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
    print('PASS: 5 input artifacts; exactly 4 requested changes; 353 bindings/metadata unchanged; '
          '25 requested and 357 composite Git hashes exact; old-manifest negative exactly 4; '
          '12 server-only client mismatches, zero server mismatches; activation false; 3 guards false.')
finally:
    cat.stdin.close()
    cat.wait()
