"""Read immutable Git blobs and exercise the unchanged legal guard in a fixture."""
import hashlib
import json
from pathlib import Path
import subprocess
import tempfile

SOURCE = 'e2341e2464d5f0c6d2f0b711cb3b68e78278225c'
BASE = '8fedc693d72b8cf599a5ead6874f286fa977f65f'
LAST_PASS = 'e942f689152ea1e36d90f840b0f62403662b2564'
CLIENT = '627e37919a317d8318e2f6bcf3af9a8ce2cfa89b'
OLD_CLIENT = '93affa392b63977cb40ae9b9610b5225f849607d'
NATIVE = 'd2c298e715dafa0a30bcee6260f50e8eefd36601'
MANIFEST = 'shared/legal/release.json'
TARGET = 'rora-frontend/src/verseNav.jsx'
FREEZE = 'backend-logic/tests/commandPanelFreeze/frozen/intent-surface.json'
GUARD = 'shared/legal/releaseGuard.mjs'
REQUEST = 'docs/reports/platform-sweep-2026-10/android/legal-binding-request.json'
PREFIX = 'docs/reports/platform-sweep-2026-10/server/'
RECEIPT = PREFIX + 'evidence/release-2-2-5-landing-binding/'
EXPECTED = {
    PREFIX + 'release-2-2-5-landing-binding.md': '5904a43874808c48169eecedb7719f5c157c242fe4bc0bcd42162cbe045b74a5',
    PREFIX + 'context.md': '10f0bcfec157093a5e119fd428d7bd963fdc3ae6afdad82d42b552d91d2739f9',
    RECEIPT + 'inputs.json': 'a19e5236a88b7aa1d29b422ed4aa595415d0f9a977d0f26947bbfd79f9d39d2e',
    RECEIPT + 'checks.json': 'a2e520bdf826c190cfaebec27466eaf86253fefd33f3f83becaacf4d614ebd14',
    RECEIPT + 'secret-scan.json': '0b2021970bc98e86ed0a7c21f40dded412f4e34c55bc202a653206ccc5543260',
}
NODE = '/Users/josh/.local/share/rora-relay/node-v22.23.3-darwin-x64/bin/node'

def git(*args):
    return subprocess.check_output(['git', *args], text=True).strip()

def sha(data):
    return hashlib.sha256(data).hexdigest()

cat = subprocess.Popen(['git', 'cat-file', '--batch'], stdin=subprocess.PIPE, stdout=subprocess.PIPE)
def blob(ref, path):
    assert Path(path).name not in {'parking.md', 'parking2.md', 'parking2.html', 'parking3.md'}
    assert not Path(path).is_absolute() and '..' not in Path(path).parts
    cat.stdin.write(f'{ref}:{path}\n'.encode())
    cat.stdin.flush()
    header = cat.stdout.readline().decode().split()
    assert len(header) == 3 and header[1] == 'blob', (ref, path, header)
    data = cat.stdout.read(int(header[2]))
    assert cat.stdout.read(1) == b'\n'
    return data

try:
    for ref in (SOURCE, BASE, LAST_PASS, CLIENT, OLD_CLIENT, NATIVE):
        assert git('rev-parse', ref + '^{commit}') == ref
    assert git('rev-parse', SOURCE + '^') == BASE
    subprocess.run(['git', 'merge-base', '--is-ancestor', LAST_PASS, SOURCE], check=True)
    for path, expected in EXPECTED.items():
        assert sha(blob(SOURCE, path)) == expected, path
    inputs = json.loads(blob(SOURCE, RECEIPT + 'inputs.json'))
    assert inputs['client'] == CLIENT and inputs['base'] == BASE
    assert len(inputs['artifacts']) == 8
    for item in inputs['artifacts']:
        assert sha(blob(CLIENT, item['path'])) == item['sha256'], item['path']
    changed = git('diff', '--name-only', BASE, SOURCE).splitlines()
    product = [p for p in changed if not p.startswith(PREFIX)]
    assert product == [MANIFEST], product
    server_delta = git('diff', '--name-only', LAST_PASS, SOURCE, '--',
                       'backend-logic', 'shared', 'scripts', '.github', 'infra', 'embed-worker').splitlines()
    assert server_delta == [MANIFEST], server_delta
    assert git('rev-parse', SOURCE + ':rora-frontend/src') == git('rev-parse', OLD_CLIENT + ':rora-frontend/src')
    assert git('rev-parse', SOURCE + ':rora-frontend/ios') == git('rev-parse', NATIVE + ':rora-frontend/ios')
    component_paths = ['rora-frontend', 'backend-logic', 'rora-admin-portal', 'rora-landing',
                       'rora-waitlist', 'aestheticBuilder', 'embed-worker', 'infra', 'scripts', '.github']
    carried_trees = {}
    for path in component_paths:
        current = git('rev-parse', SOURCE + ':' + path)
        assert current == git('rev-parse', OLD_CLIENT + ':' + path), path
        carried_trees[path] = current
    assert git('diff', '--name-only', OLD_CLIENT, BASE, '--', '.', ':(exclude)docs') == ''
    old_bytes, new_bytes = blob(BASE, MANIFEST), blob(SOURCE, MANIFEST)
    old, new = json.loads(old_bytes), json.loads(new_bytes)
    before, after = old['sourceBindings'], new['sourceBindings']
    request_bytes = blob(CLIENT, REQUEST)
    request = json.loads(request_bytes)
    assert len(after) == 357 and before.keys() == after.keys()
    assert [p for p in before if before[p] != after[p]] == [TARGET]
    assert old_bytes.replace(before[TARGET].encode(), after[TARGET].encode()) == new_bytes
    assert new['activationAllowed'] is False and request['activationAllowed'] is False
    focus = request['focusLanding225']
    assert focus['boundFilesFinal'] is True
    assert sha(blob(CLIENT, focus['helper']['path'])) == focus['helper']['sha256']
    assert focus['freezeChanges'] is None
    assert focus['mismatches'] == {TARGET: {'current': before[TARGET], 'required': after[TARGET]}}
    assert len(request['files']) == 25
    for path, entry in request['files'].items():
        assert sha(blob(CLIENT, path)) == entry['required'] == after[path], path
        assert entry['current'] == before[path], path
    combined_bad, negative_bad, server_bad = [], [], []
    for path, expected in after.items():
        actual = sha(blob(CLIENT if path.startswith('rora-frontend/') else SOURCE, path))
        if actual != expected:
            combined_bad.append(path)
        if actual != before[path]:
            negative_bad.append(path)
        if sha(blob(SOURCE, path)) != expected:
            server_bad.append(path)
        if path != TARGET:
            assert git('rev-parse', SOURCE + ':' + path) == git('rev-parse', CLIENT + ':' + path), path
    assert not combined_bad and negative_bad == server_bad == [TARGET]
    freeze_sha = sha(blob(SOURCE, FREEZE))
    assert freeze_sha == '855dc56240c566e814cbb26bf84f8db6e3facd5906f06e3a246e83f525d4b0c5'
    for path in (FREEZE, GUARD):
        assert blob(SOURCE, path) == blob(BASE, path) == blob(LAST_PASS, path) == blob(CLIENT, path)
    guards = ['rora-frontend/vercel.json', 'rora-landing/vercel.json', 'rora-waitlist/vercel.json']
    for path in guards:
        assert json.loads(blob(SOURCE, path))['git']['deploymentEnabled'] is False
        assert json.loads(Path(path).read_text())['git']['deploymentEnabled'] is False
    subprocess.run(['git', 'diff', '--check', BASE, SOURCE], check=True)

    # Exact guard and actual bound files; no product checkout modification.
    # A unique local fixture lives only inside this managed worktree.
    with tempfile.TemporaryDirectory(prefix='review-e234-', dir='.b6-builds') as tmp:
        root = Path(tmp).resolve()
        for path in set(after) | {GUARD, 'shared/legal/catalog.json', MANIFEST}:
            target = root / path
            target.parent.mkdir(parents=True, exist_ok=True)
            target.write_bytes(blob(CLIENT if path.startswith('rora-frontend/') else SOURCE, path))
        runner = root / 'verify.mjs'
        runner.write_text("import {assertLegalArtifactIntegrity,inspectLegalRelease,readLegalRelease} from './shared/legal/releaseGuard.mjs';\n"
                          "try { const r=assertLegalArtifactIntegrity();const {catalog}=readLegalRelease();"
                          "process.stdout.write(JSON.stringify({ok:true,bindings:Object.keys(r.sourceBindings).length,activationAllowed:r.activationAllowed,readinessIssues:inspectLegalRelease(catalog,r)}));}"
                          "catch(e){process.stdout.write(JSON.stringify({ok:false,code:e.code,issues:e.issues}));}\n")
        def run_guard():
            return json.loads(subprocess.check_output([NODE, str(runner)], text=True))
        positive = run_guard()
        assert positive['ok'] and positive['bindings'] == 357 and positive['activationAllowed'] is False
        (root / MANIFEST).write_bytes(old_bytes)
        negative = run_guard()
        assert negative == {'ok': False, 'code': 'legal_artifact_mismatch', 'issues': ['source_mismatch:' + TARGET]}
        (root / MANIFEST).write_bytes(new_bytes)
        (root / TARGET).write_bytes(blob(SOURCE, TARGET))
        server_only = run_guard()
        assert server_only == negative

    result = {
        'execution': 'imac-mw449tb4-oretv', 'source': SOURCE, 'foldBase': BASE,
        'lastServerPass': LAST_PASS, 'lastServerPassSeq': 2086, 'clientRequest': CLIENT,
        'serverArtifacts': [{'path': p, 'sha256': h} for p, h in EXPECTED.items()],
        'androidArtifacts': inputs['artifacts'], 'requestSha256': sha(request_bytes),
        'requestedHashesVerified': 25, 'combinedBindingsVerified': 357,
        'changedBinding': {TARGET: {'before': before[TARGET], 'after': after[TARGET]}},
        'otherBindingsUnchanged': 356, 'otherBoundGitObjectsIdentical': 356,
        'manifestByteExactExceptOneHash': True, 'activationAllowed': False,
        'foldProductPaths': product, 'sourceDiffPaths': changed,
        'serverOwnedDeltaSincePass': server_delta,
        'assembledClientSrcIdentity': OLD_CLIENT, 'carriedComponentTreesEqual93': carried_trees, 'assembledIosIdentity': NATIVE,
        'freezeSha256Unchanged': freeze_sha, 'guardSha256Unchanged': sha(blob(SOURCE, GUARD)),
        'actualGuardCombined': positive, 'actualGuardOldManifestNegative': negative,
        'actualGuardServerOnlyExpectedMismatch': server_only, 'deployGuardsFalse': guards,
        'hostedCiRequiredForThisFold': False, 'nextClientAndReleaseRequireAll10Green': True,
        'buildInstallProductionPhoneActions': 0,
        'scope': 'Source/hash and real-file fixture only; no UI, installed/live or legal readiness acceptance.',
    }
    Path(__file__).with_name('verification.json').write_text(json.dumps(result, indent=2) + '\n')
    print('PASS: 5 server + 8 Android artifacts; 25 requested and 357 combined hashes; '
          'one binding only; 356 other bindings/objects exact; actual guard positive357 '
          '+ old-manifest/server-only negatives exactly verseNav; activation false.')
finally:
    cat.stdin.close()
    cat.wait()
