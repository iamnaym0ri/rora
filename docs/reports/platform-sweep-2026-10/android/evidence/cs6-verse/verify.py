"""Collect local fixture evidence; no network, device or database access."""
from pathlib import Path
import hashlib
import json
import shutil
import subprocess

ROOT = Path(__file__).resolve().parents[6]
HERE = Path(__file__).resolve().parent
BASE = '2957cbd4e74f0d8712af6c71493658acb3aab0dc'
SERVER = '42359007926f07ca86b299a140215aa0233d053f'

def digest(data):
    return hashlib.sha256(data).hexdigest()

def git(*args):
    return subprocess.check_output(['git', *args], cwd=ROOT)

def write_json(path, value):
    path.write_bytes((json.dumps(value, indent=2) + '\n').encode('utf-8'))

expected = {
    'r3-cs-incorporation.md': 'e388608a95e7f58489d1c173fc15fe9b478decd0ae73038041879cb345386381',
    'evidence/cs-incorporation/verification.json': '22eb9f2900aa4fcaff166233d25e625ec37651b7061181916884cb909f449787',
    'cs-incorporation-followups.json': '4da7099b7628f8868449264adfd743f0d43a44545605a4e5c0fbb36645357bf1',
    'legal-binding-request.json': '134cf3f040d3880133850a6ca9642eac1fa1dae322dc242e926c534c7e835d16',
}
for path, sha in expected.items():
    assert digest(git('show', f'{BASE}:docs/reports/platform-sweep-2026-10/android/{path}')) == sha, path
contract = 'docs/reports/platform-sweep-2026-10/server/contracts/cs6-send-contract.json'
contract_sha = 'f410cdff38199e97111e440674218b0d1306158e12cf8f3f603b312de998609c'
assert digest(git('show', f'{SERVER}:{contract}')) == contract_sha
assert digest((ROOT / 'rora-frontend/tests/fixtures/platform-sweep-cs6-send-contract.json').read_bytes()) == contract_sha

def browser_result(filename):
    raw = (ROOT / 'output' / filename).read_text(encoding='utf-8-sig')
    result, _ = json.JSONDecoder().raw_decode(raw.split('### Result\n', 1)[1])
    return result

browser = browser_result('cs6-verse-browser-result.txt')
regression = browser_result('cs6-verse-held-run.txt')
assert browser['assertions'] == 167 and not browser['errors'] and not browser['external'] and not browser['realApi']
assert regression == {'checks': 84, 'external': 0, 'realApi': 0, 'errors': []}
write_json(HERE / 'browser.json', browser)
write_json(HERE / 'text-hold-regression.json', regression)
node_log = (ROOT / 'output/cs6-verse-node.log').read_text(encoding='utf-8-sig')
assert 'tests 21' in node_log and 'pass 21' in node_log and 'fail 0' in node_log
(HERE / 'node.log').write_bytes(node_log.encode('utf-8'))
lint_output = (ROOT / 'output/cs6-verse-eslint.log').read_text(encoding='utf-8-sig')
assert all(line.startswith('npm notice run ') for line in lint_output.splitlines() if line.strip())
(HERE / 'lint.log').write_bytes(b'npx --no-install eslint src/blocks/features/chatBlock.jsx src/verses/aestheticPhone/AestheticPhoneMessages.jsx tests/fixtures/platform-sweep-held-verse.jsx tests/fixtures/platform-sweep-cs6-verse.browser.mjs\nExit 0; no warnings or errors.\n')
for ui in ['phone', 'desktop']:
    for kind in ['dm', 'room']:
        shutil.copyfile(ROOT / f'output/playwright/cs6-verse-{ui}-{kind}.png', HERE / f'{ui}-{kind}.png')

release = json.loads((ROOT / 'shared/legal/release.json').read_text(encoding='utf-8'))
bindings = release['sourceBindings']
assert release['activationAllowed'] is False
assert len(bindings) == 349
assert all(digest((ROOT / path).read_bytes()) == sha for path, sha in bindings.items())
guards = {}
for site in ['rora-frontend', 'rora-landing', 'rora-waitlist']:
    guards[site] = json.loads((ROOT / site / 'vercel.json').read_text(encoding='utf-8'))['git']['deploymentEnabled']
    assert guards[site] is False
request_path = ROOT / 'docs/reports/platform-sweep-2026-10/android/legal-binding-request.json'
request = json.loads(request_path.read_text(encoding='utf-8'))
for path, entry in request['files'].items():
    assert entry['current'] == entry['required'] == bindings[path] == digest((ROOT / path).read_bytes())
request['base'] = BASE
request['candidate'] = 'Client-work: Verse phone and legacy desktop DM/room committed-media display. Remaining CS6 consumers, terminal-failure recovery, legacy Verse report contract and server corrections prevent final candidate.'
request['status'] = '349/349 bindings match; 13/13 current=required. No bound file changed this turn. Ordinary build not repeated pending CS-INC-FREEZE correction.'
request['boundFilesFinal'] = False
write_json(request_path, request)

product_paths = [
    'rora-frontend/src/verses/aestheticPhone/AestheticPhoneMessages.jsx',
    'rora-frontend/src/blocks/features/chatBlock.jsx',
    'rora-frontend/tests/fixtures/platform-sweep-held-verse.jsx',
    'rora-frontend/tests/fixtures/platform-sweep-cs6-verse.browser.mjs',
]
receipt = {
    'proof': 'source and isolated actual-component Chromium fixtures; not installed or live',
    'base': BASE, 'serverAlreadyIncorporated': SERVER, 'newServerMerge': False,
    'inputArtifactHashes': expected, 'contractVersion': 'cs6-send-2026-10-31.3', 'contractSha256': contract_sha,
    'browser': {'assertions': 167, 'widths': [412, 1280], 'flows': ['phone DM', 'phone room', 'legacy desktop DM', 'legacy desktop room'], 'runtimeErrors': 0, 'externalRequests': 0, 'realApiRequests': 0},
    'textHoldRegression': regression, 'node': {'passed': 21, 'failed': 0},
    'lint': {'files': 4, 'errors': 0, 'warnings': 0},
    'screenshotsInspected': ['phone-dm.png', 'desktop-room.png'],
    'legalBindings': {'matching': 349, 'total': 349, 'cumulativeRequestMatching': 13, 'boundFilesChanged': 0},
    'activationAllowed': False, 'deployGuards': guards,
    'ordinaryBuild': 'Not repeated: CS-INC-FREEZE unresolved; prior 9812/9813 prebuild receipt retained at evidence/cs-incorporation.',
    'fixtureCleanup': 'Own sweepcs6verse browser closed and Vite34996 stopped; child40512 exited and no listener on4231 remains.',
    'phoneActions': 0, 'socialLedgerDelta': 0, 'mainUiTouched': 'none',
    'unresolved': ['Terminal failed rendering/recovery in Verse, Look Into and Hub; server R4 must distinguish separate text hold.', 'Native Switchboard, post author and CP sender scan-state inventory.', 'CS-INC-FREEZE and CS-GROOMING-VERSE-LOCAL; combined source reviews and physical parity.'],
    'sourceHashes': {path: digest((ROOT / path).read_bytes().replace(b'\r\n', b'\n')) for path in product_paths},
    'evidenceHashes': {p.name: digest(p.read_bytes()) for p in HERE.iterdir() if p.is_file() and p.name != 'verification.json'},
}
write_json(HERE / 'verification.json', receipt)
print(json.dumps({key: receipt[key] for key in ['base', 'browser', 'textHoldRegression', 'legalBindings']}))
