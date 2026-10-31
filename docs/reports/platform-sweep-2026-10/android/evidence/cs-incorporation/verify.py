"""Source/fixture receipt only; no network, database, phone or deployment."""
from pathlib import Path
import hashlib
import json
import shutil
import subprocess

ROOT = Path(__file__).resolve().parents[6]
HERE = Path(__file__).resolve().parent
SERVER = '42359007926f07ca86b299a140215aa0233d053f'
BASE = '9f3ce6647dacc8683f00f069907952c1a590db92'
MERGE = '774b3ebc413b66edb19d6736d628fefb4ee449fd'
def digest(data):
    return hashlib.sha256(data).hexdigest()
def git(*args):
    return subprocess.check_output(['git', *args], cwd=ROOT)
expected = {
    'docs/reports/platform-sweep-2026-10/server/phase3-round3.md': '94503e5884b10da406a054906747834b575f28332885da2513d373805d92e423',
    'shared/legal/release.json': '0b5d8d7d4cf43a85431048a52ae7e80450e9c60c71158f3f516ae871c72ea6f3',
    'docs/reports/platform-sweep-2026-10/server/contracts/cs6-send-contract.json': 'f410cdff38199e97111e440674218b0d1306158e12cf8f3f603b312de998609c',
    'docs/reports/platform-sweep-2026-10/server/contracts/report-reasons-contract.json': '804bcfa24f0829cdd7e62797ddad10833b2fe0561e7b2b681ac311ee51c9770a',
    'docs/reports/platform-sweep-2026-10/server/contracts/minor-mode-contract.json': '72034f954c6113f804457212abbcff6e25c02ab07aaa1669e37a1c75e8af7ded',
    'docs/reports/platform-sweep-2026-10/server/context.md': '1997262f240f52317633bb3c9ef5569196cc03647eee4cb7e5898cc0c2fcbaf7',
}
for path, sha in expected.items():
    assert digest(git('show', f'{SERVER}:{path}')) == sha, path
assert git('rev-list', '--parents', '-n', '1', MERGE).decode().split() == [MERGE, BASE, SERVER]
assert not git('diff', SERVER, '--', 'backend-logic', 'rora-admin-portal', 'shared', 'embed-worker')
release = json.loads((ROOT / 'shared/legal/release.json').read_text(encoding='utf-8'))
bindings = release['sourceBindings']
assert release['activationAllowed'] is False
assert len(bindings) == 349
assert all(digest((ROOT / path).read_bytes()) == sha for path, sha in bindings.items())
guards = {}
for site in ['rora-frontend', 'rora-landing', 'rora-waitlist']:
    config = json.loads((ROOT / site / 'vercel.json').read_text(encoding='utf-8'))
    guards[site] = config['git']['deploymentEnabled']
    assert guards[site] is False
raw = (ROOT / 'output/sweep-grooming-result.txt').read_text(encoding='utf-8-sig')
browser, _ = json.JSONDecoder().raw_decode(raw.split('### Result\n', 1)[1])
assert browser['assertions'] == 325 and not browser['errors'] and not browser['external'] and not browser['realApi']
(HERE / 'browser.json').write_text(json.dumps(browser, indent=2) + '\n', encoding='utf-8')
for width in [1280, 412]:
    shutil.copyfile(ROOT / f'output/playwright/grooming-report-{width}.png', HERE / f'report-{width}.png')
for source, name in [('sweep-cs-incorporate-build.log', 'ordinary-build.log'), ('sweep-grooming-node.log', 'node.log'), ('sweep-grooming-lint.log', 'lint.log')]:
    shutil.copyfile(ROOT / 'output' / source, HERE / name)
for path in HERE.iterdir():
    if path.suffix in ['.json', '.log', '.py']:
        path.write_bytes(path.read_bytes().replace(b'\r\n', b'\n'))
build = (HERE / 'ordinary-build.log').read_text(encoding='utf-8')
assert '9812/9813 passed' in build and 'unusableFileError' in build
assert '18/18 checks passed' in build and '17 files clean' in build
lock_hashes = {path: digest((ROOT / path).read_bytes()) for path in ['rora-frontend/package-lock.json', 'backend-logic/package-lock.json']}
assert lock_hashes['rora-frontend/package-lock.json'] == '2105a67b1c584477e8b25bf16dfb16fb092015c6ab4ee78d0340e17a37be631e'
receipt = {
    'proof': 'source and isolated actual-component fixtures; not installed or live',
    'base': BASE, 'server': SERVER, 'merge': MERGE,
    'inputArtifactHashes': expected, 'legalBindings': {'matching': 349, 'total': 349},
    'activationAllowed': False, 'deployGuards': guards, 'lockHashes': lock_hashes,
    'browser': {'assertions': 325, 'widths': [1280, 412], 'runtimeErrors': 0, 'externalRequests': 0, 'realApiRequests': 0},
    'node': {'passed': 8, 'failed': 0}, 'lint': {'files': 4, 'errors': 0, 'warnings': 0},
    'ordinaryBuild': {'passed': False, 'phase': 'prebuild', 'isolationFiles': 17, 'operations': '18/18', 'freeze': '9812/9813',
        'failure': 'embedded.resources.http.viaImportedHelper adds unusableFileError from approved CS-1 change a7e56ba1b; server baseline review needed',
        'viteReached': False, 'guardBypassed': False, 'newArtifact': False},
    'backendContractRuntimeCheck': 'Not executed: backend zod is not installed. Legacy reason gap is source evidence only.',
    'fixtureCleanup': 'Owned sweepgrooming browser and Vite32656 stopped. Abandoned non-listening prior CS1 fixture34396 and child42380 stopped after path/parent verification to release esbuild lock.',
    'phoneActions': 0, 'socialLedgerDelta': 0,
    'evidenceHashes': {p.name: digest(p.read_bytes()) for p in HERE.iterdir() if p.is_file() and p.name != 'verification.json'},
}
(HERE / 'verification.json').write_bytes((json.dumps(receipt, indent=2) + '\n').encode('utf-8'))
request_path = ROOT / 'docs/reports/platform-sweep-2026-10/android/legal-binding-request.json'
request = json.loads(request_path.read_text(encoding='utf-8'))
request['base'] = BASE
request['mergedServer'] = SERVER
for path, item in request['files'].items():
    item['current'] = bindings[path]
    item['required'] = digest((ROOT / path).read_bytes())
request['instruction'] = 'CS server-source incorporated once; all thirteen cumulative requested hashes folded. No refresh requested. Preserve activationAllowed=false.'
request['candidate'] = 'Client-work: CS incorporation plus shared Main/Verse grooming report reason. Remaining CS6 consumers, legacy Verse report contract and server freeze baseline prevent final candidate.'
request['status'] = '349/349 bindings match; 13/13 current=required. No bound file changed this turn. Ordinary build stopped at server-owned CP freeze baseline, not bindings.'
request['boundFilesFinal'] = False
request_path.write_text(json.dumps(request, indent=2) + '\n', encoding='utf-8')
print(json.dumps({key: receipt[key] for key in ['base', 'server', 'merge', 'legalBindings', 'browser', 'ordinaryBuild']}))
