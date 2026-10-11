"""Audit the final committed source and retained checks without device access."""
import hashlib
import json
import pathlib
import plistlib
import subprocess
import sys
import xml.etree.ElementTree as ET
from datetime import datetime, timezone

SOURCE = pathlib.Path(sys.argv[1])
OUT = pathlib.Path(__file__).resolve().parent
BASE = '41d97a3a574d97d79fa651478e250cd389ee4be3'
C = 'afe687f6a2f644bf8d8d277c134998f3ec97de11'
UI = '233e00c47cd90f2b9936176c47b56907a5d6ef57'
ANDROID = 'b13a92a2802b95c3536d74e4a9f093daaa69ceca'
CONNECTION = '0a3374b3c5eaea0ca5d3622db1c35a2732f56547'
IOS = '2dfede21baa5a72a7cf50253a364c7752ef34ebc'

def git(*args):
    return subprocess.check_output(['git', *args], cwd=SOURCE)

def rev(value):
    return git('rev-parse', value).decode().strip()

def blob(commit, path):
    return git('show', commit + ':' + path)

assert rev('HEAD') == C
assert rev(C + ':rora-frontend') == 'b35762a985dde8c21a7c3d415bed1c83c9222ff9'
assert rev(C + '^{tree}') == 'eab283cc5d51cd4ae4d7abc3680f6bf1bdecfbcf'
assert git('diff', 'HEAD', '--name-only') == b''
assert git('show', '-s', '--format=%P', C).decode().strip().split() == [ANDROID, IOS]
for ancestor in [ANDROID, CONNECTION, IOS, UI, BASE]:
    subprocess.run(['git', 'merge-base', '--is-ancestor', ancestor, C], cwd=SOURCE, check=True)

contributions = {
    UI: ['rora-frontend/src/main/main.css', 'rora-frontend/capacitor.config.ts', 'rora-frontend/vite.mobile.config.mjs', 'rora-frontend/tests/visual/inbox-large-text.spec.ts', 'rora-frontend/tests/visual/mobile-messages-phase3.spec.ts'],
    ANDROID: ['rora-frontend/android/app/src/main/AndroidManifest.xml'],
    CONNECTION: ['rora-frontend/src/components/AccountStateScreen.jsx', 'rora-frontend/src/mobile/mobileExperience.css', 'rora-frontend/tests/visual/c7-connection-state.spec.ts', 'rora-frontend/tests/visual/mobile-phase3-experience.spec.ts'],
    IOS: ['rora-frontend/ios/App/App/AppDelegate.swift'],
}
changed = sorted(git('diff', '--name-only', BASE, C).decode().splitlines())
assert changed == sorted(path for paths in contributions.values() for path in paths)
preserved = []
for commit, paths in contributions.items():
    for path in paths:
        data = blob(C, path)
        assert data == blob(commit, path), path
        assert data.replace(b'\r\n', b'\n') == (SOURCE / path).read_bytes().replace(b'\r\n', b'\n'), path
        preserved.append({'path': path, 'contribution_commit': commit, 'blob': rev(C + ':' + path), 'sha256': hashlib.sha256(data).hexdigest()})

unchanged_paths = [
    'rora-frontend/src/Auth.jsx', 'rora-frontend/src/authContext.js',
    'rora-frontend/src/main/contracts/accountState.js', 'rora-frontend/src/main/contracts/accountGate.js',
    'rora-frontend/src/components/DeletionRecovery.jsx', 'rora-frontend/src/components/ConnectivityBanner.jsx',
    'rora-frontend/src/platform/sessionBoundary.js', 'rora-frontend/src/platform/durableRecoveryStorage.js',
    'rora-frontend/src/platform/reliableActions.js', 'rora-frontend/src/platform/nativeKeyboard.js',
    'rora-frontend/src/main/messages/hooks/useMessageScroll.js',
    'rora-frontend/src/main/messages/MessagesSection.jsx',
    'rora-frontend/src/main/messages/components/LookIntoNativeConversation.jsx',
    'rora-frontend/ios/App/App/Info.plist', 'rora-frontend/ios/App/App/SceneDelegate.swift',
    'rora-frontend/index.html', 'rora-frontend/vite.config.js',
]
unchanged = []
for path in unchanged_paths:
    data = blob(C, path)
    assert data == blob(BASE, path), path
    unchanged.append({'path': path, 'sha256': hashlib.sha256(data).hexdigest()})

manifest = ET.fromstring(blob(C, contributions[ANDROID][0]))
ns = '{http://schemas.android.com/apk/res/android}'
main = next(x for x in manifest.findall('./application/activity') if x.get(ns + 'name') == '.MainActivity')
assert main.get(ns + 'screenOrientation') == 'portrait'
plist = plistlib.loads(blob(C, 'rora-frontend/ios/App/App/Info.plist'))
assert plist['UISupportedInterfaceOrientations'] == ['UIInterfaceOrientationPortrait', 'UIInterfaceOrientationLandscapeLeft', 'UIInterfaceOrientationLandscapeRight']
assert len(plist['UISupportedInterfaceOrientations~ipad']) == 4
assert b'UIDevice.current.userInterfaceIdiom == .phone ? .portrait : .all' in blob(C, contributions[IOS][0])
guards = {p: json.loads(blob(C, p))['git']['deploymentEnabled'] for p in ['rora-frontend/vercel.json', 'rora-landing/vercel.json', 'rora-waitlist/vercel.json']}
assert all(x is False for x in guards.values())

tests = json.loads((OUT / 'results.json').read_text(encoding='utf-8-sig'))
assert tests['stats']['expected'] == 8 and tests['stats']['unexpected'] == 0 and tests['stats']['skipped'] == 0
interactions = json.loads((OUT / 'interaction-results.json').read_text())
assert len(interactions['records']) == 19
assert all(x.get('status') == 'PASS' or x.get('result') == 'PASS' for x in interactions['records'])
zoom = json.loads((OUT / 'zoom-keyboard-verification.json').read_text())
assert zoom['websiteUnchanged'] and zoom['results'][0]['after']['scale'] > 1.2
assert zoom['results'][1]['after']['scale'] == 1 and zoom['results'][1]['final']['scrollY'] > 100

bundle = OUT / 'consolidated-client.bundle'
bundle_check = subprocess.run(['git', 'bundle', 'verify', str(bundle)], cwd=SOURCE, capture_output=True, check=True)
(OUT / 'bundle-verify.txt').write_bytes(bundle_check.stdout + bundle_check.stderr)
assert C in git('bundle', 'list-heads', str(bundle)).decode()
(OUT / 'complete-client.patch').write_bytes(git('diff', '--full-index', BASE, C))
result = {
    'recorded_at_utc': datetime.now(timezone.utc).isoformat(), 'C': C,
    'frontend_tree': rev(C + ':rora-frontend'), 'root_tree': rev(C + '^{tree}'),
    'parents': [ANDROID, IOS], 'base_accepted_C': BASE,
    'changed_files': changed, 'preserved_contributions': preserved,
    'unchanged_sensitive_and_adjacent_paths': unchanged,
    'whole_delta_exactly_accounted_for': True, 'tracked_source_clean': True,
    'test_carry_to_final': 'All Chromium-tested connection/UI/config blobs equal their tested inputs; only iPhone AppDelegate is additional to the test-stage runtime. Authored iOS SDK checks are carried as authored evidence, not Windows-run checks.',
    'chromium': tests['stats'], 'component_checks': 19,
    'contracts': '25 PASS; contracts.log', 'component_lint': 'PASS; empty lint.log',
    'zoom': 'PASS including assert-gated text-field DOM focus/typing; browser model, not OS keyboard or phone gestures',
    'orientation': {'android': 'portrait manifest verified', 'ios': 'phone app mask portrait; other idioms all; plist and SceneDelegate unchanged', 'ios_sdk_check_here': False, 'physical': 'NOT_RUN'},
    'deployment_guards': guards,
    'bundle': {'path': bundle.name, 'sha256': hashlib.sha256(bundle.read_bytes()).hexdigest(), 'prerequisite': UI, 'ref': 'refs/heads/android/c7-client-consolidated'},
    'device_access': False, 'installed': 'pr-14/R4 unchanged', 'build_install_deploy': False,
}
(OUT / 'source-verification.json').write_text(json.dumps(result, indent=2) + '\n', encoding='utf-8', newline='\n')
print(json.dumps({'C': C, 'files_accounted_for': len(changed), 'checks': 'PASS', 'bundle': result['bundle']}))
