"""Verify this chunk's provenance, fixture result and source ownership."""
import hashlib
import json
import subprocess
from pathlib import Path
ROOT = Path(__file__).resolve().parents[6]
HERE = Path(__file__).resolve().parent
BASE = '667ff366b9fa03f2db914b44882eb1c0cdea07f6'
SERVER = '211f625cf82ed388067048712da408b7095310f4'
def git(*args):
    return subprocess.check_output(['git', *args], cwd=ROOT)
def sha(data):
    return hashlib.sha256(data).hexdigest()
def file_sha(path):
    return sha((ROOT / path).read_bytes())
inputs = {
    'docs/reports/platform-sweep-2026-10/android/r3-cs6-post-view.md': 'e50def920b3d987fcefb7b0eaac35d7ccdf23adef8570abf55d2bfab4f9a7442',
    'docs/reports/platform-sweep-2026-10/android/evidence/cs6-post-view/verification.json': '5a606546326d3ad779d8bf08404997e5b111b2482a41048f9c3d6d92e5f29255',
    'docs/reports/platform-sweep-2026-10/android/legal-binding-request.json': '5d2ffe335691935424fd83b9a535838dea31bcdeafc16ed62d21fb5f63ceeb95',
}
for path, expected in inputs.items():
    assert sha(git('show', f'{BASE}:{path}')) == expected, path
subprocess.run(['git', 'merge-base', '--is-ancestor', SERVER, BASE], cwd=ROOT, check=True)
assert not git('diff', SERVER, '--', 'backend-logic', 'shared/legal', 'embed-worker', 'rora-admin-portal')
fixture = 'rora-frontend/tests/fixtures/platform-sweep-cs6-send-contract.json'
assert file_sha(fixture) == 'f410cdff38199e97111e440674218b0d1306158e12cf8f3f603b312de998609c'
release = json.loads((ROOT / 'shared/legal/release.json').read_text(encoding='utf-8'))
assert release['activationAllowed'] is False
pending = {p: file_sha(p) for p, h in release['sourceBindings'].items() if file_sha(p) != h}
assert set(pending) == {'rora-frontend/src/main/sections/FeedSection.jsx', 'rora-frontend/src/verses/aestheticPhone/AestheticPhonePostFocus.jsx'}
request = json.loads((ROOT / 'docs/reports/platform-sweep-2026-10/android/legal-binding-request.json').read_text(encoding='utf-8'))
assert request['boundFilesFinal'] is False and len(request['files']) == 14
for p, entry in request['files'].items():
    assert entry['required'] == file_sha(p), p
guards = {p: json.loads((ROOT / p / 'vercel.json').read_text(encoding='utf-8'))['git']['deploymentEnabled'] for p in ['rora-frontend', 'rora-landing', 'rora-waitlist']}
assert all(value is False for value in guards.values())
browser = json.loads((HERE / 'browser.json').read_text(encoding='utf-8'))
assert browser['checks'] == 204 and not browser['pageExceptions'] and not browser['externalRequests'] and not browser['realApiRequests']
authored = ['src/verses/VersePostNotice.jsx', 'src/verses/aestheticPhone/AestheticPhoneFeed.jsx', 'src/verses/aestheticPhone/AestheticPhonePostFocus.jsx', 'src/blocks/features/feedBlock.jsx', 'src/blocks/features/grunge/postFocusBlock.jsx', 'tests/contracts/cs6NativePostProjection.test.mjs', 'tests/fixtures/platform-sweep-cs6-native-post.jsx', 'tests/fixtures/platform-sweep-cs6-native-post.html', 'tests/fixtures/platform-sweep-cs6-native-post.browser.mjs']
result = {
    'base': BASE, 'serverSource': SERVER, 'repeatMerge': False, 'inputsVerified': inputs,
    'serverPathsEqualSource': True, 'contract': {'version': 'cs6-send-2026-10-31.3', 'sha256': file_sha(fixture)},
    'browser': {'assertions': 204, 'widths': [412, 1280], 'pageExceptions': 0, 'externalRequests': 0, 'realApiRequests': 0, 'draftProof': 'phone at both widths; desktop/tablet at1280, their routed layout', 'fixturesOnly': True},
    'node': {'tests': 27, 'passed': 27, 'failed': 0, 'newTests': 4, 'files': ['tests/contracts/cs6NativePostProjection.test.mjs', 'src/main/contracts/postAdmission.test.mjs', 'src/platform/protectedMedia.test.mjs']},
    'negativeControl': 'Four new actual-normalizer tests fail on BASE because it drops the moderation projection; current4/4.',
    'lint': {'files': 8, 'errors': 0, 'warnings': 2, 'baseWarnings': 'Same filtersKey and toggleLike warnings reproduced against exact BASE source bodies.'},
    'screenshotsInspected': ['cs6-native-post-phone-focus-removed-412.png', 'cs6-native-post-tablet-focus-removed-1280.png', 'cs6-native-post-feed-1280.png'],
    'legalBindings': {'matching': len(release['sourceBindings']) - len(pending), 'total': len(release['sourceBindings']), 'pending': pending, 'cumulativeFiles': 14, 'boundFilesFinal': False},
    'activationAllowed': False, 'deployGuards': guards,
    'ordinaryBuild': 'Await terminal failed recovery and FINAL binding request/fold. No ordinary build or release artifact this turn; guarded serve-only fixture.',
    'frontendLockSha256': file_sha('rora-frontend/package-lock.json'), 'backendLockSha256': file_sha('backend-logic/package-lock.json'),
    'sourceHashes': {'rora-frontend/' + p: file_sha('rora-frontend/' + p) for p in authored},
    'evidenceHashes': {p.name: sha(p.read_bytes()) for p in HERE.iterdir() if p.is_file() and p.name != 'verification.json'},
    'phoneActions': 0, 'socialLedgerDelta': 0, 'migrationApplications': 0, 'mainUiTouched': 'none; native Verse surfaces only',
    'cleanup': 'Owned Playwright sweepnativepost closed and foreground Vite41606 stopped. 12 inherited untracked entries preserved.',
    'unresolved': ['Look Into/Verse/Hub terminal failed recovery', 'Server60d18b34 correction available as peer context; not incorporated or re-reviewed here', 'FINAL binding request/fold, guarded build, combined reviews, physical parity, granted release'],
}
assert result['frontendLockSha256'] == '2105a67b1c584477e8b25bf16dfb16fb092015c6ab4ee78d0340e17a37be631e'
assert result['backendLockSha256'] == 'c71cf5a5f14155e0e848c29566cd8ddcd7fa13d90f7b7161c0d160a3d83e49f5'
(HERE / 'verification.json').write_text(json.dumps(result, indent=2) + '\n', encoding='utf-8', newline='\n')
print(json.dumps({'inputsVerified': len(inputs), 'browserAssertions': 204, 'legalMatching': result['legalBindings']['matching'], 'pendingBindings': len(pending)}))
