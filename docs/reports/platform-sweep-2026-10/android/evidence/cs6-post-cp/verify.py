"""Collect source/isolated fixture proof. No network, phone or database access."""
from pathlib import Path
import hashlib
import json
import shutil
import subprocess

ROOT = Path(__file__).resolve().parents[6]
HERE = Path(__file__).resolve().parent
BASE = '41743f16be5e5bccb4a001eff28ce96d85b1414a'
sha = lambda b: hashlib.sha256(b).hexdigest()
def write(path, value):
    path.write_bytes((json.dumps(value, indent=2) + '\n').encode())

inputs = {
    'r3-cs6-hub.md': '700600254992f6de3bd23dc488719436e4abcc1367aaaeeb72dd94ff0929ad00',
    'evidence/cs6-hub/verification.json': 'd5d2ec9137b333dcf08913911639f1221658428e6d51a734e6693368c5f2b604',
    'legal-binding-request.json': 'b1ba2924284c16d3bc6ec012ada679b8625ea54417f4307192de2fedb7c2899a',
}
for path, digest in inputs.items():
    assert sha(subprocess.check_output(['git', 'show', f'{BASE}:docs/reports/platform-sweep-2026-10/android/{path}'], cwd=ROOT)) == digest
contract = ROOT / 'rora-frontend/tests/fixtures/platform-sweep-cs6-send-contract.json'
contract_sha = sha(contract.read_bytes().replace(b'\r\n', b'\n'))
assert contract_sha == 'f410cdff38199e97111e440674218b0d1306158e12cf8f3f603b312de998609c'
raw = (ROOT / 'output/cs6-post-cp-browser-result.txt').read_text(encoding='utf-8-sig')
browser, _ = json.JSONDecoder().raw_decode(raw.split('### Result\n', 1)[1])
assert browser['assertions'] == 113 and not any(browser[k] for k in ['errors', 'external', 'realApi'])
write(HERE / 'browser.json', browser)
node = (HERE / 'node.log').read_text(encoding='utf-8-sig')
assert all(text in node for text in ['tests 177', 'pass 177', 'fail 0'])
(HERE / 'node.log').write_bytes(node.encode())
lint = (HERE / 'lint.log').read_text(encoding='utf-8-sig')
assert not any(line.strip() and not line.startswith('npm notice run ') for line in lint.splitlines())
(HERE / 'lint.log').write_bytes(lint.encode())
for surface in ['design', 'resources']:
    for width in [412, 1280]:
        shutil.copyfile(ROOT / f'output/playwright/cs6-post-cp-{surface}-{width}.png', HERE / f'{surface}-{width}.png')
release = json.loads((ROOT / 'shared/legal/release.json').read_text())
bindings = release['sourceBindings']
changed = {path: sha((ROOT / path).read_bytes()) for path, digest in bindings.items() if sha((ROOT / path).read_bytes()) != digest}
assert list(changed) == ['rora-frontend/src/main/sections/FeedSection.jsx']
request = json.loads((HERE.parents[1] / 'legal-binding-request.json').read_text())
assert len(request['files']) == 14
assert all(entry['required'] == sha((ROOT / path).read_bytes()) for path, entry in request['files'].items())
guards = {site: json.loads((ROOT / site / 'vercel.json').read_text())['git']['deploymentEnabled'] for site in ['rora-frontend', 'rora-landing', 'rora-waitlist']}
assert release['activationAllowed'] is False and all(value is False for value in guards.values())
paths = subprocess.check_output(['git', 'diff', '--name-only', '--', 'rora-frontend'], cwd=ROOT).decode().splitlines()
paths += ['rora-frontend/src/main/contracts/postAdmission.js', 'rora-frontend/src/main/contracts/postAdmission.test.mjs']
paths += [f'rora-frontend/tests/fixtures/platform-sweep-cs6-post-cp.{ext}' for ext in ['jsx', 'html', 'vite.mjs', 'browser.mjs']]
receipt = {
    'proof': 'Source and isolated Chromium component fixtures; not physical, installed or live.',
    'base': BASE, 'inputArtifactHashes': inputs,
    'serverAlreadyIncorporated': '42359007926f07ca86b299a140215aa0233d053f', 'newServerMerge': False,
    'contract': {'version': 'cs6-send-2026-10-31.3', 'sha256': contract_sha},
    'browser': {'assertions': 113, 'widths': [412, 1280], 'pageErrors': 0, 'externalRequests': 0, 'realApiRequests': 0,
                'consoleLimit': 'Inherited React key-spread development warning in composer; not a page exception.'},
    'node': {'tests': 177, 'pass': 177, 'fail': 0, 'files': 10, 'newTests': 12},
    'lint': {'files': 18, 'errors': 0, 'warnings': 0},
    'screenshotsInspected': ['design-412.png', 'resources-1280.png'],
    'legalBindings': {'matching': 348, 'total': 349, 'cumulativeRequestFiles': 14, 'pending': changed},
    'activationAllowed': False, 'deployGuards': guards,
    'ordinaryBuild': 'Not repeated pending CS-INC-FREEZE; pending FeedSection binding listed cumulatively, no bypass.',
    'fixtureCleanup': 'CLI sweepcs6postcp closed; owned Vite process16564/session50231 stopped; no4242 listener.',
    'phoneActions': 0, 'socialLedgerDelta': 0,
    'mainUiTouched': 'Approved CS6: automatic post-check completion and feed appeal notice; chosen audience wording without a delivery claim.',
    'unresolved': ['Post media fallback/removal display consumers.', 'Look Into/Verse/Hub terminal failed recovery after server R4.', 'Server narrow corrections, restricted Verse-local grooming route, guarded candidate build and independent/physical/live verification.'],
    'sourceHashes': {p: sha((ROOT / p).read_bytes().replace(b'\r\n', b'\n')) for p in paths},
    'evidenceHashes': {p.name: sha(p.read_bytes()) for p in HERE.iterdir() if p.is_file() and p.name != 'verification.json'},
}
write(HERE / 'verification.json', receipt)
print(json.dumps({k: receipt[k] for k in ['base', 'browser', 'node', 'legalBindings']}))
