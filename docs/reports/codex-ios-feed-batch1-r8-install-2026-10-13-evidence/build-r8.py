from pathlib import Path
import datetime
import hashlib
import json
import os
import re
import subprocess

ROOT = Path('/Users/josh/Projects/rora-ios-feed1-r8')
FRONTEND = ROOT / 'rora-frontend'
EVIDENCE = Path(__file__).resolve().parent
NODE_BIN = Path('/Users/josh/.cache/rora-audit-toolchain/node-v22.23.3-darwin-x64/bin')
PROFILE = Path('/Users/josh/.cache/rora-ios-tooling/harness/release-profile.env')

def git(*args):
    return subprocess.check_output(['git', '-C', str(ROOT), *args], text=True).strip()

assert git('rev-parse', 'HEAD') == 'aa0044689e4a893eb059b29e0f032c54745fc98a'
assert git('rev-parse', 'HEAD^{tree}') == '7b367c786bc1dfebbc9289c4444243caf75bc741'
assert git('rev-parse', 'HEAD:rora-frontend') == '0dd4646e7d51d75fcaa22e845b24425600a2c92c'
assert git('rev-parse', 'HEAD:backend-logic') == 'c465ff15d117db7ffdea2b479044f6c2019c3a27'
assert not git('diff', '--name-only', 'HEAD')

env = {k: v for k, v in os.environ.items() if k in ['HOME', 'TMPDIR', 'LANG', 'LC_ALL', 'USER', 'LOGNAME']}
env['PATH'] = str(NODE_BIN) + ':/usr/bin:/bin:/usr/sbin:/sbin:/usr/local/bin'
profile = {}
for line in PROFILE.read_text().splitlines():
    match = re.fullmatch(r'export ([A-Z0-9_]+)=(.*)', line)
    if match:
        assert match[1] in {'RORA_RELEASE_CHANNEL', 'RORA_APP_ID', 'RORA_APP_NAME', 'RORA_APP_VERSION', 'RORA_APP_BUILD', 'RORA_LINK_HOST', 'VITE_BACKEND_URL', 'VITE_MOBILE_SITE_ORIGIN'}
        profile[match[1]] = match[2]
env.update(profile)
(EVIDENCE / 'build-profile.json').write_text(json.dumps(profile, indent=2) + '\n')
steps = []

def run(name, command, cwd=FRONTEND):
    print(name + ' START', flush=True)
    started = datetime.datetime.now(datetime.timezone.utc).isoformat()
    with (EVIDENCE / (name + '.log')).open('w') as stream:
        result = subprocess.run(command, cwd=cwd, env=env, stdout=stream, stderr=subprocess.STDOUT)
    steps.append({'step': name, 'command': command, 'cwd': str(cwd), 'started': started, 'ended': datetime.datetime.now(datetime.timezone.utc).isoformat(), 'exitCode': result.returncode})
    (EVIDENCE / 'build-steps.json').write_text(json.dumps(steps, indent=2) + '\n')
    print(name + ' exit=' + str(result.returncode), flush=True)
    if result.returncode:
        raise SystemExit(result.returncode)

run('mobile-web-build', [str(NODE_BIN / 'npm'), 'run', 'build:mobile'])
run('capacitor-sync', [str(NODE_BIN / 'node'), 'node_modules/@capacitor/cli/bin/capacitor', 'sync', 'ios'])

# Capacitor resolves symlinked dependencies into generated relative package paths.
# Prove each path resolves to the identical local package before native compilation.
package_path = FRONTEND / 'ios/App/CapApp-SPM/Package.swift'
original = subprocess.check_output(['git', '-C', str(ROOT), 'show', 'HEAD:rora-frontend/ios/App/CapApp-SPM/Package.swift'], text=True)
old_paths = re.findall(r'path: "([^"]+)"', original)
new_paths = re.findall(r'path: "([^"]+)"', package_path.read_text())
assert len(old_paths) == len(new_paths)
equivalence = [{'source': old, 'generated': new, 'sameResolvedPackage': (package_path.parent / old).resolve() == (package_path.parent / new).resolve()} for old, new in zip(old_paths, new_paths)]
assert all(item['sameResolvedPackage'] for item in equivalence)
(EVIDENCE / 'build-path-equivalence.json').write_text(json.dumps(equivalence, indent=2) + '\n')
changed = git('diff', '--name-only', 'HEAD').splitlines()
assert all(name == 'rora-frontend/ios/App/CapApp-SPM/Package.swift' for name in changed), changed

settings = [key + '=' + profile[key] for key in ['RORA_APP_ID', 'RORA_APP_NAME', 'RORA_APP_VERSION', 'RORA_APP_BUILD', 'RORA_LINK_HOST']]
common = ['xcodebuild', '-project', 'App.xcodeproj', '-scheme', 'App', '-allowProvisioningUpdates']
run('debug-build', common + ['build', '-configuration', 'Debug', '-destination', 'generic/platform=iOS', '-derivedDataPath', '../DerivedData'] + settings, FRONTEND / 'ios/App')
archive = FRONTEND / 'ios/build/feed-batch1-r8-aa004468-release.xcarchive'
assert not archive.exists()
run('archive-build', common + ['archive', '-configuration', 'Release', '-destination', 'generic/platform=iOS', '-archivePath', str(archive), '-derivedDataPath', '../DerivedData-release'] + settings, FRONTEND / 'ios/App')

# Restore only the reviewed generated path normalization; no runtime edit or diagnostic overlay.
package_path.write_text(original)
assert not git('diff', '--name-only', 'HEAD')
logs = {p.name: {'bytes': p.stat().st_size, 'sha256': hashlib.sha256(p.read_bytes()).hexdigest()} for p in EVIDENCE.glob('*.log')}
(EVIDENCE / 'build-log-hashes.json').write_text(json.dumps(logs, indent=2) + '\n')
print('R8 Debug and Release archive PASS; tracked source restored and clean', flush=True)
