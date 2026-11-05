"""Independent read-only Git-blob comparison of the requested three-value fold."""
import hashlib
import json
from pathlib import Path
import subprocess

SOURCE = '1d4f0f5a5901819772188768c8caf825f8f3a996'
BASE = 'f3f5a86179d1d9f9bfdb546a99e2d1d085192c27'
PASS = 'f780f221500516b4c7db4c17cddd54571fcb6f88'
PEER = 'e47ce6143a91a740a8b28a8b3afe03f43930e111'
OLD_CLIENT = '8c98051d0a7a0ff542072ba0e45e53c285f914c7'
NATIVE = 'd2c298e715dafa0a30bcee6260f50e8eefd36601'
MANIFEST = 'shared/legal/release.json'
FREEZE = 'backend-logic/tests/commandPanelFreeze/frozen/intent-surface.json'
REQUEST = 'docs/reports/platform-sweep-2026-10/android/legal-binding-request.json'
PREFIX = 'docs/reports/platform-sweep-2026-10/server/'
EVIDENCE = PREFIX + 'evidence/release-2-2-5-canonical-author-bindings/'
EXPECTED = {
    PREFIX + 'release-2-2-5-canonical-author-bindings.md': '83944f4898c6821dcbc28931451c8495805ba3d489438b9625de5c00f9fb3419',
    PREFIX + 'context.md': '23490113b5027cb771800d24159004c123acf41942bc3d47dc8ddebc96914964',
    EVIDENCE + 'inputs.json': '5ccc69ff98567dd1d7bb229a54e289649f1e7441051814ef5d401a7516c18bd1',
    EVIDENCE + 'fold-proof.json': '81e2217a44458b19077908482784773f68b0fc4dd4c872f63c483ee442d837f2',
    EVIDENCE + 'legal-proof.json': '22a197b70a8e94b05a67e8c7fd9246fd46205f370af734fe9299b1c71069d35c',
    EVIDENCE + 'checks.json': 'b52d8684e04f1004aa7e9cfb72c57b01a81f1ac89b83e8e995baaee2d9729d6b',
    EVIDENCE + 'scope.json': 'c5f8e5d2f81250719e6a20ad4d13e499d671f3caf22133e1532194e7351b7cb8',
}

def git(*args):
    return subprocess.check_output(['git', *args], text=True).strip()

cat = subprocess.Popen(['git', 'cat-file', '--batch'], stdin=subprocess.PIPE, stdout=subprocess.PIPE)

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
    for ref in (SOURCE, BASE, PASS, PEER, OLD_CLIENT, NATIVE):
        assert git('rev-parse', ref + '^{commit}') == ref
    for ref in (BASE, PASS):
        subprocess.run(['git', 'merge-base', '--is-ancestor', ref, SOURCE], check=True)
    artifacts = []
    for path, expected in EXPECTED.items():
        actual = sha(blob(SOURCE, path))
        assert actual == expected, path
        artifacts.append({'path': path, 'sha256': actual})
    inputs = json.loads(blob(SOURCE, EVIDENCE + 'inputs.json'))
    assert inputs['base'] == BASE and inputs['peer'] == PEER
    assert len(inputs['artifacts']) == 8
    for item in inputs['artifacts']:
        assert sha(blob(PEER, item['path'])) == item['sha256'], item['path']
    changed = git('diff', '--name-only', BASE, SOURCE).splitlines()
    product = [p for p in changed if not p.startswith(PREFIX)]
    assert product == [FREEZE, MANIFEST], product
    server_delta = git('diff', '--name-only', PASS, SOURCE, '--', 'backend-logic', 'shared', 'infra', 'embed-worker').splitlines()
    assert server_delta == product, server_delta
    # Assembly carries the already reviewed client and native sources, not new edits.
    assert git('rev-parse', SOURCE + ':rora-frontend/src') == git('rev-parse', OLD_CLIENT + ':rora-frontend/src')
    assert git('rev-parse', SOURCE + ':rora-frontend/ios') == git('rev-parse', NATIVE + ':rora-frontend/ios')
    old = json.loads(blob(BASE, MANIFEST))
    new = json.loads(blob(SOURCE, MANIFEST))
    request_bytes = blob(PEER, REQUEST)
    request = json.loads(request_bytes)
    before, after = old['sourceBindings'], new['sourceBindings']
    assert before.keys() == after.keys() and len(after) == 357
    assert {k: v for k, v in old.items() if k != 'sourceBindings'} == {
        k: v for k, v in new.items() if k != 'sourceBindings'}
    assert new['activationAllowed'] is False and request['activationAllowed'] is False
    requested = request['canonicalAuthor225']
    assert requested['reviewBase'] == OLD_CLIENT and requested['boundFilesFinal'] is True
    binding_delta = [p for p in before if before[p] != after[p]]
    assert binding_delta == requested['currentMismatches'] == ['rora-frontend/src/verseNav.jsx']
    values = []
    for path in binding_delta:
        entry = request['files'][path]
        actual = sha(blob(PEER, path))
        assert before[path] == entry['current']
        assert after[path] == entry['required'] == actual
        values.append({'path': path, 'before': before[path], 'after': after[path]})
    assert len(request['files']) == 25
    for path, entry in request['files'].items():
        assert sha(blob(PEER, path)) == entry['required'] == after[path], path
    combined_bad, old_bad, server_bad = [], [], []
    for path, expected in after.items():
        ref = PEER if path.startswith('rora-frontend/') else SOURCE
        actual = sha(blob(ref, path))
        if actual != expected:
            combined_bad.append(path)
        if actual != before[path]:
            old_bad.append(path)
        if sha(blob(SOURCE, path)) != expected:
            server_bad.append(path)
    assert not combined_bad
    assert old_bad == server_bad == binding_delta
    frozen_old = json.loads(blob(BASE, FREEZE))
    frozen_new = json.loads(blob(SOURCE, FREEZE))
    freeze_request = requested['freezeRequest']
    assert freeze_request == inputs['freezeRequest'] and freeze_request['path'] == FREEZE
    arm = [a for a in frozen_old['arms'] if a['intents'] == ['OPEN_POST_MODAL']]
    assert len(arm) == 1
    assert set(freeze_request['changes']) == {'bodyHash', 'bodyChars'}
    for key, value in freeze_request['changes'].items():
        assert arm[0][key] == value['from']
        arm[0][key] = value['to']
    assert frozen_old == frozen_new  # No other baseline value changed, including line metadata.
    unchanged_tools = ['backend-logic/tests/commandPanelFreeze/intentSurface.mjs',
                       'backend-logic/tests/commandPanelFreeze/paths.mjs',
                       'backend-logic/tests/commandPanelFreeze/regenerate.mjs']
    for path in unchanged_tools:
        assert blob(SOURCE, path) == blob(BASE, path) == blob(PASS, path)
    guards = ['rora-frontend/vercel.json', 'rora-landing/vercel.json', 'rora-waitlist/vercel.json']
    for path in guards:
        assert json.loads(blob(SOURCE, path))['git']['deploymentEnabled'] is False
        assert json.loads(Path(path).read_text())['git']['deploymentEnabled'] is False
    subprocess.run(['git', 'diff', '--check', BASE, SOURCE], check=True)
    result = {
        'execution': 'imac-mw3e6y0o-7a8jo', 'source': SOURCE,
        'lastServerPass': PASS, 'lastServerPassSeq': 2053, 'foldBase': BASE, 'peer': PEER,
        'suppliedArtifacts': artifacts, 'peerArtifacts': inputs['artifacts'],
        'requestSha256': sha(request_bytes), 'changedBindings': values,
        'unchangedBindings': 356, 'metadataUnchanged': True, 'activationAllowed': False,
        'requestedPeerHashesVerified': 25, 'compositeGitHashesVerified': 357,
        'oldManifestNegativePaths': old_bad, 'serverCheckoutMismatchPaths': server_bad,
        'serverCheckoutServerMismatches': 0, 'freezeChanges': freeze_request['changes'],
        'otherFreezeValuesUnchanged': True, 'unchangedScannerPaths': unchanged_tools,
        'foldProductPaths': product, 'serverOwnedDeltaSincePass': server_delta,
        'assembledClientSrcIdentity': OLD_CLIENT, 'assembledIosIdentity': NATIVE,
        'deployGuardsFalse': guards, 'sourceDiffPaths': changed,
        'proofScope': 'Independent source hash/scope comparison; no behavior, installed/live, or full legal readiness claim.',
        'hostedCiRequiredForThisFold': False, 'combinedClientAndReleaseEachRequireAllGreen': True,
        'buildsInstallsCiReruns': 0,
    }
    Path(__file__).with_name('hash-verification.json').write_text(json.dumps(result, indent=2) + '\n')
    print('PASS: 7 server + 8 peer artifacts; 25 request + 357 composite hashes; '
          '1 binding + 2 freeze values only; 356 bindings/metadata unchanged; '
          'old-manifest negative and server-only mismatch exactly verseNav; activation false.')
finally:
    cat.stdin.close()
    cat.wait()
