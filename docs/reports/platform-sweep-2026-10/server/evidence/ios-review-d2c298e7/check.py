"""Read exact Git objects; run existing link tests in a disposable source copy."""
import hashlib
import json
import os
from pathlib import Path
import plistlib
import re
import subprocess
import tempfile

ROOT = Path(__file__).resolve().parents[6]
OUT = Path(__file__).resolve().parent
SOURCE = 'd2c298e715dafa0a30bcee6260f50e8eefd36601'
BASE = '35b27392b4df3f7147fbccf2111988492968991c'
CLIENT = 'd90d4f0196a3e44322a6c674221ba878b47995a3'

def git(*args):
    return subprocess.check_output(['git', *args], cwd=ROOT)

def blob(commit, path):
    return git('show', f'{commit}:{path}')

def sha(data):
    return hashlib.sha256(data).hexdigest()

inputs = {
    'release225-universal-links.md': 'd1184491ee9993d3950e7b0efb884421349bdab2bf22afe4abcf6f2d1836d0d4',
    'context.md': '1a97f1285d3e7d3c53047c5ecf179bc3b876b6a3592c1e81da7e41ccac102da8',
    'evidence/release225-w06/signed-build.json': '42fe74892a509edd839388c14d42ec92730387fd16a6b0e8a7b2c15d643e44e6',
    'evidence/release225-w06/association-read.json': '489f84dbb3118575c0148b002861b43e3eb8bba593a242d253908de711fa782f',
}
prefix = 'docs/reports/platform-sweep-2026-10/imac/'
for path, expected in inputs.items():
    assert sha(blob(SOURCE, prefix + path)) == expected, path
receipt = json.loads(blob(SOURCE, prefix + 'evidence/release225-w06/signed-build.json'))
assert git('rev-parse', SOURCE + ':rora-frontend/ios').decode().strip() == receipt['nativeTree']
assert git('rev-parse', receipt['nativeSource'] + ':rora-frontend/ios').decode().strip() == receipt['nativeTree']
assert receipt['clientSource'] == CLIENT

native = 'rora-frontend/ios/'
changed = git('diff', '--name-only', BASE, SOURCE, '--', native).decode().splitlines()
assert changed == [native + name for name in [
    'App/App/App.entitlements', 'App/App/SceneDelegate.swift', 'rora-build.sh']]
(OUT / 'native.diff').write_bytes(git('diff', '--unified=0', BASE, SOURCE, '--', native))
git('diff', '--check', BASE, SOURCE, '--', native)
old_ent = plistlib.loads(blob(BASE, native + 'App/App/App.entitlements'))
new_ent = plistlib.loads(blob(SOURCE, native + 'App/App/App.entitlements'))
domains = 'com.apple.developer.associated-domains'
assert new_ent[domains] == old_ent[domains] + ['applinks:www.rorasocial.com']
assert {k: v for k, v in new_ent.items() if k != domains} == {k: v for k, v in old_ent.items() if k != domains}
privacy_bytes = blob(SOURCE, native + 'App/App/PrivacyInfo.xcprivacy')
assert privacy_bytes == blob(BASE, native + 'App/App/PrivacyInfo.xcprivacy')
privacy = plistlib.loads(privacy_bytes)
assert len(privacy['NSPrivacyCollectedDataTypes']) == 15
scene = blob(SOURCE, native + 'App/App/SceneDelegate.swift').decode()
old_scene = blob(BASE, native + 'App/App/SceneDelegate.swift').decode()
tail = '    func scene(_ scene: UIScene, openURLContexts'
assert scene[scene.index(tail):] == old_scene[old_scene.index(tail):]

sdk = ROOT / 'rora-frontend/node_modules/@capacitor/ios'
assert json.loads((sdk / 'package.json').read_text())['version'] == '8.5.2'
lock = json.loads(blob(CLIENT, 'rora-frontend/package-lock.json'))
assert lock['packages']['node_modules/@capacitor/ios']['version'] == '8.5.2'
assert json.loads((ROOT / 'rora-frontend/node_modules/@capacitor/core/package.json').read_text())['version'] == lock['packages']['node_modules/@capacitor/core']['version']
sdk_files = [sdk / 'Capacitor/Capacitor/CAPSceneDelegateProxy.swift', sdk / 'Capacitor/Capacitor/CAPBridgeViewController.swift']

tests = ['rora-frontend/src/platform/nativeLinkOwner.test.mjs', 'rora-frontend/src/platform/deviceIntegration.test.mjs']
copied = {}
env = {'PATH': os.environ['PATH'], 'NODE_ENV': 'test', 'TZ': 'UTC'}
with tempfile.TemporaryDirectory(prefix='exact-client-', dir=OUT) as directory:
    temporary = Path(directory)
    def copy(path):
        path = os.path.normpath(path)
        assert path.startswith('rora-frontend/src/'), path
        if path in copied:
            return
        data = blob(CLIENT, path)
        copied[path] = sha(data)
        target = temporary / path
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes(data)
        for relative in re.findall(r"(?:from\s*|import\s*\(\s*)['\"](\.[^'\"]+)['\"]", data.decode()):
            copy(str(Path(path).parent / relative))
    for test in tests:
        copy(test)
    (temporary / 'rora-frontend/package.json').write_text('{"type":"module"}\n')
    (temporary / 'rora-frontend/node_modules').symlink_to(ROOT / 'rora-frontend/node_modules', target_is_directory=True)
    shell = blob(SOURCE, native + 'rora-build.sh').decode()
    assert shell.startswith('#!/bin/zsh\n')
    guard = shell.split('<<\'PY\' || fail "entitlements"\n', 1)[1].split('\nPY\n', 1)[0]
    compile(guard, 'rora-build.sh embedded entitlement guard', 'exec')
    group = '9W8CN9V8NR.com.rorasocial.app.notifications'
    app = {**new_ent, 'keychain-access-groups': [group]}
    for label, checked_domains, expected in [
        ('exact three domains', new_ent[domains], 0),
        ('missing www', old_ent[domains], 1),
        ('unexpected origin', new_ent[domains] + ['applinks:evil.invalid'], 1),
    ]:
        checked = {**app, domains: checked_domains}
        check = subprocess.run(['python3', '-c', guard, json.dumps(checked), json.dumps({'keychain-access-groups': [group]})],
                               env=env, capture_output=True, text=True)
        assert check.returncode == expected, label
    result = subprocess.run(['node', '--test', '--test-reporter=tap', *tests], cwd=temporary, env=env, capture_output=True, text=True)
    (OUT / 'link-tests.tap').write_text(result.stdout + result.stderr)
    assert result.returncode == 0, result.stderr
    assert '# tests 16' in result.stdout and '# pass 16' in result.stdout

result = {
    'source': SOURCE, 'acceptedBase': BASE, 'priorReview': '#1600 / report at 744cd391',
    'inputArtifacts': inputs, 'nativeTree': receipt['nativeTree'], 'changedNativePaths': changed,
    'entitlementDelta': ['applinks:www.rorasocial.com'],
    'otherEntitlementsUnchanged': True, 'privacyManifestUnchanged': True,
    'privacyManifestSha256': sha(privacy_bytes), 'privacyTypes': 15,
    'warmForwardingAndBridgeBodyUnchanged': True,
    'signedBuild': 'iMac attestation only; native tree independently matches; no binary available on server',
    'sdkVersion': '8.5.2', 'sdkLocalSourceSha256': {str(p.relative_to(ROOT)): sha(p.read_bytes()) for p in sdk_files},
    'tests': {'source': CLIENT, 'passed': 16, 'failed': 0, 'files': copied,
              'node': subprocess.check_output(['node', '--version'], env=env, text=True).strip(),
              'capacitorCore': lock['packages']['node_modules/@capacitor/core']['version']},
    'embeddedEntitlementGuard': '3/3: exact domains accepted, missing www and extra origin refused',
    'shellSyntax': 'iMac zsh attestation carried; zsh unavailable here; whole script not executed',
    'reviewerSetupCorrections': [
        'Initial bash -n failed on both base and candidate because this is a zsh script. No native defect inferred; no build ran.',
        'Initial copied-client run passed 15/16; camera fixture lacked @capacitor/core in the disposable copy. Reused installed dependency after verifying exact locked version; no install or source edit.',
    ],
    'nativeDiffCheck': 'PASS',
    'phone': 'not accessed; no new physical proof', 'production': 'no fresh request; association receipt carried',
}
(OUT / 'checks.json').write_text(json.dumps(result, indent=2) + '\n')
print(json.dumps({'inputs': '4/4', 'nativeFilesChanged': len(changed), 'linkTests': '16/16', 'entitlementGuard': '3/3', 'privacy': 'unchanged, 15 types'}))
