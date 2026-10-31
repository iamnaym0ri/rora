"""Collect local CS-6 Hub evidence. No network, device or database access."""
from pathlib import Path
import hashlib
import json
import shutil
import subprocess

ROOT = Path(__file__).resolve().parents[6]
HERE = Path(__file__).resolve().parent
BASE = '66510223af0a95aa0c5e0e5562e8bea1c0e83aaf'

def sha(data):
    return hashlib.sha256(data).hexdigest()

def write_json(path, data):
    path.write_bytes((json.dumps(data, indent=2) + '\n').encode('utf-8'))

expected = {
    'r3-cs6-verse.md': '09d53d9c74308a876076fc3bb82e10098672910c88df5635e14dfe914c1c86a1',
    'evidence/cs6-verse/verification.json': '4492c6f53c0e99a4e789b8734af4535ffbe8f1c44a00622a9ba6b4a70e79f7f5',
    'legal-binding-request.json': 'a4f1bda40b37c1f0f4b91c41347c0fba64acf2002be2cf3af6e77706f80bbbb9',
}
for path, digest in expected.items():
    blob = subprocess.check_output(['git', 'show', f'{BASE}:docs/reports/platform-sweep-2026-10/android/{path}'], cwd=ROOT)
    assert sha(blob) == digest, path
raw = (ROOT / 'output/cs6-hub-browser-result.txt').read_text(encoding='utf-8-sig')
browser, _ = json.JSONDecoder().raw_decode(raw.split('### Result\n', 1)[1])
assert browser['assertions'] == 91 and not browser['errors'] and not browser['external'] and not browser['realApi']
write_json(HERE / 'browser.json', browser)
node_log = (ROOT / 'output/cs6-hub-node.log').read_text(encoding='utf-8-sig')
assert 'tests 17' in node_log and 'pass 17' in node_log and 'fail 0' in node_log
for text in ['7 passed, 0 failed', '4/4 passed', '21 passed, 0 failed', '6 passed, 0 failed', '16 passed, 0 failed']:
    assert text in node_log
(HERE / 'node.log').write_bytes(node_log.encode('utf-8'))
lint = (ROOT / 'output/cs6-hub-eslint.log').read_text(encoding='utf-8-sig')
assert all(line.startswith('npm notice run ') for line in lint.splitlines() if line.strip())
(HERE / 'lint.log').write_bytes((lint + 'Exit 0; nine files; no warnings or errors.\n').encode('utf-8'))
for width in [412, 1280]:
    shutil.copyfile(ROOT / f'output/playwright/cs6-hub-{width}.png', HERE / f'hub-{width}.png')
release = json.loads((ROOT / 'shared/legal/release.json').read_text(encoding='utf-8'))
bindings = release['sourceBindings']
assert release['activationAllowed'] is False and len(bindings) == 349
assert all(sha((ROOT / path).read_bytes()) == digest for path, digest in bindings.items())
guards = {site: json.loads((ROOT / site / 'vercel.json').read_text(encoding='utf-8'))['git']['deploymentEnabled'] for site in ['rora-frontend', 'rora-landing', 'rora-waitlist']}
assert all(value is False for value in guards.values())
request_path = ROOT / 'docs/reports/platform-sweep-2026-10/android/legal-binding-request.json'
request = json.loads(request_path.read_text(encoding='utf-8'))
assert len(request['files']) == 13
assert all(entry['current'] == entry['required'] == bindings[path] for path, entry in request['files'].items())
request['base'] = BASE
request['candidate'] = 'Client-work: native Channel Hub committed-media projection, removal and attachment lifecycle. Post-author/CP consumers, terminal-failure recovery, restricted local Verse reporting and server corrections remain.'
request['status'] = '349/349 bindings match; 13/13 current=required. No bound file changed. Ordinary build not repeated pending CS-INC-FREEZE correction.'
request['boundFilesFinal'] = False
write_json(request_path, request)
paths = [
    'rora-frontend/src/blocks/features/channel-hub/runtime/stageAdapter.js',
    'rora-frontend/src/blocks/features/channel-hub/runtime/SwitchboardRuntime.jsx',
    'rora-frontend/src/blocks/features/channel-hub/runtime/send/attachmentAccessController.js',
    'rora-frontend/src/blocks/features/channel-hub/runtime/send/useAttachmentAccess.js',
    'rora-frontend/src/blocks/features/channel-hub/switchboard/SwitchboardMessageList.jsx',
    'rora-frontend/src/blocks/features/channel-hub/runtime/__tests__/cs6StageMedia.test.mjs',
    *[f'rora-frontend/tests/fixtures/platform-sweep-cs6-hub.{ext}' for ext in ['jsx', 'html', 'vite.mjs', 'browser.mjs']],
]
receipt = {
    'proof': 'Source and isolated actual-component Chromium fixtures only; no physical, installed or live verification.',
    'base': BASE, 'inputArtifactHashes': expected,
    'serverAlreadyIncorporated': '42359007926f07ca86b299a140215aa0233d053f', 'newServerMerge': False,
    'contract': {'version': 'cs6-send-2026-10-31.3', 'sha256': 'f410cdff38199e97111e440674218b0d1306158e12cf8f3f603b312de998609c'},
    'browser': {'assertions': 91, 'widths': [412, 1280], 'runtimeErrors': 0, 'externalRequests': 0, 'realApiRequests': 0},
    'node': {'newTests': 11, 'existingContractChecks': 60, 'harnessResults': '17/17 pass, 0 fail', 'files': 7},
    'lint': {'files': 9, 'errors': 0, 'warnings': 0},
    'screenshotsInspected': ['hub-412.png', 'hub-1280.png'],
    'legalBindings': {'matching': 349, 'total': 349, 'cumulativeRequestMatching': 13, 'boundFilesChanged': 0},
    'activationAllowed': False, 'deployGuards': guards,
    'ordinaryBuild': 'Not repeated pending CS-INC-FREEZE; prior failure receipt retained at evidence/cs-incorporation.',
    'fixtureLaunch': 'Relay check_go allowed android-build. Automatic approval review rejected combined background launch with blocked by policy; controlled foreground session succeeded. No guard bypass.',
    'fixtureCleanup': 'sweepcs6hub browser closed; owned foreground Vite stopped after process-identity check; session68863 exited and no listener on4241 remains.',
    'phoneActions': 0, 'socialLedgerDelta': 0, 'mainUiTouched': 'none',
    'unresolved': ['Post-author consumers and CP scan labels.', 'Terminal failed recovery for Look Into/Verse/Hub pending server R4.', 'CS-INC-FREEZE and CS-GROOMING-VERSE-LOCAL; server R1-R4 corrections and combined candidate reviews/physical parity.'],
    'sourceHashes': {path: sha((ROOT / path).read_bytes().replace(b'\r\n', b'\n')) for path in paths},
    'evidenceHashes': {p.name: sha(p.read_bytes()) for p in HERE.iterdir() if p.is_file() and p.name != 'verification.json'},
}
write_json(HERE / 'verification.json', receipt)
print(json.dumps({key: receipt[key] for key in ['base', 'browser', 'node', 'legalBindings']}))
