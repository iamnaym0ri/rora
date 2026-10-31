"""Record the ordinary build and exact source identities; no network or device use."""
from pathlib import Path
import hashlib
import json
import subprocess

ROOT = Path(__file__).resolve().parents[6]
HERE = Path(__file__).resolve().parent
BASE = '268a7e428c97dca958a811849411cc64bffabbfa'
REVIEW = '3eef61b3212a2a24bbebf739abd1d13b20a643ce'
SERVER = '7bff04a5208d3b596a9767588555051c91cccf03'
BUILD_SOURCE = '1539c867c4b9e6b8ea57636c7151b7393da9d266'
sha = lambda data: hashlib.sha256(data).hexdigest()
read = lambda path: (ROOT / path).read_bytes()
git = lambda *args: subprocess.check_output(['git', *args], cwd=ROOT)
decode = lambda data: json.loads(data.decode('utf-8-sig'))

inputs = {
    'docs/reports/platform-sweep-2026-10/server/phase3-round3.md': '98b724c7fb35c07054162ab35730b0548e50c138a503e0dc8ce670795c27b832',
    'shared/legal/release.json': '9593384c4af071acf9454d9e5172015d8a3751b04402a1951e12d882752eb55d',
    'docs/reports/platform-sweep-2026-10/server/context.md': '070cc121038d21b7da69aa614681a31c47cdd9134145bca54792fd400988f724',
}
for path, expected in inputs.items():
    assert sha(git('show', SERVER + ':' + path)) == expected, path
legal = decode(read('shared/legal/release.json'))
for path, expected in legal['sourceBindings'].items():
    assert sha(read(path)) == expected, path
assert legal['activationAllowed'] is False
assert len(legal['sourceBindings']) == 349
request = decode(read('docs/reports/platform-sweep-2026-10/android/legal-binding-request.json'))
assert request['mergedServer'] == SERVER and request['boundFilesFinal'] is True
assert len(request['files']) == 14
for path, entry in request['files'].items():
    assert entry['current'] == entry['required'] == legal['sourceBindings'][path] == sha(read(path))
assert not git('diff', SERVER, '--name-only', '--', 'backend-logic', 'rora-admin-portal', 'shared', 'embed-worker').strip()
assert not git('diff', BASE, '--name-only', '--', 'rora-frontend').strip()
locks = {
    'rora-frontend/package-lock.json': '2105a67b1c584477e8b25bf16dfb16fb092015c6ab4ee78d0340e17a37be631e',
    'backend-logic/package-lock.json': 'c71cf5a5f14155e0e848c29566cd8ddcd7fa13d90f7b7161c0d160a3d83e49f5',
}
for path, expected in locks.items():
    assert sha(read(path)) == expected, path
guards = {path: decode(read(path))['git']['deploymentEnabled'] for path in [
    'rora-frontend/vercel.json', 'rora-landing/vercel.json', 'rora-waitlist/vercel.json']}
assert all(value is False for value in guards.values())
build = (HERE / 'ordinary-build.txt').read_text('utf-8-sig')
for marker in ['17 files clean', '18/18 checks passed', '9813/9813 passed', '2980 modules transformed',
               'Private-data-plane bundle assertion passed: 92 text assets, 9096410 bytes, 0 forbidden findings.']:
    assert marker in build, marker

markers = ['tests/fixtures/', 'platform-sweep-room-remove', 'platform-sweep-call-sdk',
           'fixtureControlsLoseAfterRecord', 'fixtureSettingsHook', 'fixtureHubRetry',
           'fixtureChannelMode', 'fixtureRoomMode', 'fixtureFinishSend', 'fixtureResult',
           'sweep-minor-baseline', 'window.fixture']
assets = {}
dist = ROOT / 'rora-frontend/dist'
for path in sorted(dist.rglob('*')):
    if not path.is_file():
        continue
    data = path.read_bytes()
    assets[path.relative_to(dist).as_posix()] = sha(data)
    if path.suffix in ['.js', '.html', '.json', '.map']:
        text = data.decode('utf-8')
        for marker in markers:
            assert marker not in text, (path.name, marker)
assert not any(path.endswith('.map') for path in assets)
public_pages = ['terms', 'privacy', 'contact', 'child-safety', 'delete-account',
                'community-guidelines', 'legal/history', 'legal/upcoming']
for page in public_pages:
    text = (dist / ('public-legal/' + page + '.html')).read_text('utf-8')
    assert '<h1>' in text and '<section' in text, page
assert 'safety-checks-interim' in (dist / 'public-legal/privacy.html').read_text('utf-8')

production_paths = sorted(git('ls-files', 'rora-frontend/src', 'rora-frontend/scripts',
    'rora-frontend/public', 'rora-frontend/package.json', 'rora-frontend/package-lock.json',
    'rora-frontend/vite.config.js', 'rora-frontend/index.html').decode().splitlines())
fingerprint = sha('\n'.join(path + '\0' + sha(read(path)) for path in production_paths).encode())
delta = git('diff', '--name-only', REVIEW, BUILD_SOURCE, '--', 'rora-frontend').decode().splitlines()
delta_hashes = {path: sha(read(path)) if (ROOT / path).is_file() else None for path in delta}
reports = ['r3-contract-corrections', 'r3-cs1-refusals', 'r3-cs1-reader-visuals',
    'r3-cs1-showcase', 'r3-cs1-main-composer', 'r3-cs1-aesthetic', 'r3-cs1-desktop',
    'r3-cs1-verse', 'r3-interim-and-lookinto', 'r3-settings719', 'r3-call-admission-and-birthday',
    'r3-in-call-reporting', 'r3-cs-incorporation', 'r3-cs-corrections-verse-report',
    'r3-cs6-send-main', 'r3-cs6-recovery', 'r3-cs6-lookinto', 'r3-cs6-verse', 'r3-cs6-hub',
    'r3-cs6-post-cp', 'r3-cs6-post-view', 'r3-cs6-native-post', 'r3-cs6-native-retry',
    'r3-cs6-verse-dm-retry', 'r3-cs6-channel-retry', 'r3-cs6-lookinto-channel-retry',
    'r3-cs6-room-fallback', 'r3-media-baseline']
carry = {'docs/reports/platform-sweep-2026-10/android/' + name + '.md':
    sha(read('docs/reports/platform-sweep-2026-10/android/' + name + '.md')) for name in reports}
contracts = {path.relative_to(ROOT).as_posix(): {'sha256': sha(path.read_bytes()),
    'version': decode(path.read_bytes()).get('version')} for path in sorted(
    (ROOT / 'docs/reports/platform-sweep-2026-10/server/contracts').glob('*.json'))}
result = {
    'status': 'pass', 'execution': 'android-mvwa51mk-c7kmn', 'base': BASE,
    'reviewBase': REVIEW, 'server': SERVER, 'buildSource': BUILD_SOURCE, 'inputHashes': inputs,
    'bindings': 349, 'activationAllowed': False, 'locks': locks, 'guards': guards,
    'frontendUnchangedThisTurn': True, 'frontendProductionInputFiles': len(production_paths),
    'frontendProductionInputSha256': fingerprint, 'clientDeltaFiles': delta_hashes,
    'carriedReports': carry, 'contracts': contracts,
    'ordinaryBuild': {'command': 'npm run build', 'mode': 'production (ordinary)', 'exitCode': 0,
        'npmCi': 'npm ci --no-audit --no-fund', 'npmCiExitCode': 0, 'isolationFiles': 17,
        'operations': 18, 'freezeChecks': 9813, 'transformedModules': 2980,
        'privatePlaneTextAssets': 92, 'privatePlaneFindings': 0, 'publicRoutes': public_pages,
        'fixtureMarkersAbsent': markers, 'sourceMaps': 0, 'assets': assets,
        'assetManifestSha256': sha(json.dumps(assets, sort_keys=True).encode())},
    'fixtureCleanup': 'Abandoned prior Hub fixture16792, parent39444 and esbuild child2040 identified by exact path/command. Non-listening fixture16792 stopped; child exited. npm ci then passed. No other checkout or shared service touched.',
    'phoneActions': 0, 'socialActions': 0, 'skillsUsedThisTurn': [],
    'limitations': ['Carried source/fixture proofs are not physical or live verification.',
        'Client-contract and iPhone parity delta reviews pending; server binding review runs separately.',
        'No install, deploy, migration application, legal activation or store artifact.',
        'CS6 scan-on-attach, rolling rescan, room retry contract and Hub release receipt contract deferred after release2.',
        'CS4 awaits NCMEC interface; provider setup, store and legal owner gates remain.'],
}
(HERE / 'verification.json').write_text(json.dumps(result, indent=2) + '\n', encoding='utf-8', newline='\n')
print(json.dumps({'status': 'pass', 'bindings': 349, 'assets': len(assets),
    'deltaFiles': len(delta), 'carriedReports': len(carry), 'fingerprint': fingerprint}))
