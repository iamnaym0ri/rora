"""Verify local build/capture receipts; never print recovery contents or credentials.

Run from the managed worktree after the CP-00 read-only capture and Xcode build.
Raw captures and signed artifacts stay under the untracked .b6-builds directory.
"""
from pathlib import Path
import datetime
import hashlib
import json
import plistlib
import subprocess

ROOT = Path.cwd()
OUT = ROOT / '.b6-builds/cp00-readiness-r2'
PRIVATE = OUT / 'private'
EVIDENCE = Path(__file__).resolve().parent
STAGE1 = ROOT / '.b6-builds/stage2-readiness/stage1-receipt'
BUILD = ROOT / '.b6-builds/release-9a2ca7cc'
SOURCE = 'be45f2bb2833a6dc7f56a549cc19f80f416e521d'
RELEASE = '9a2ca7cc1890aaa3a961c2932b2cdf8efa1375bc'


def read(path):
    return json.loads(path.read_text())


def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def git(*args):
    return subprocess.check_output(['git', *args], text=True).strip()


def write(name, value):
    (EVIDENCE / name).write_text(json.dumps(value, indent=2) + '\n')


at = datetime.datetime.now(datetime.timezone.utc).isoformat()
old = read(STAGE1 / 'artifacts.json')['ordinary']
app = OUT / 'ordinary.app'
assets = {str(p.relative_to(app / 'public')): sha(p)
          for p in sorted((app / 'public').rglob('*')) if p.is_file()}
subprocess.run(['codesign', '--verify', '--deep', '--strict', str(app)], check=True)
subprocess.run(['codesign', '-d', '--extract-certificates=' + str(OUT / 'certificate'), str(app)],
               check=True, capture_output=True)
entitlements = plistlib.loads(subprocess.check_output(
    ['codesign', '-d', '--entitlements', ':-', str(app)], stderr=subprocess.DEVNULL))
identity = plistlib.loads((app / 'Info.plist').read_bytes())
native = git('rev-parse', SOURCE + ':rora-frontend/ios')
shared = git('rev-parse', SOURCE + ':rora-frontend/src')
changed = git('diff', '--name-only', RELEASE, SOURCE).splitlines()
checks = {
    'sourceDiffFromRIsDocsOnly': all(p.startswith('docs/') for p in changed),
    'nativeTreeEqualsR': native == git('-C', str(BUILD), 'rev-parse', 'HEAD:rora-frontend/ios'),
    'sharedTreeEqualsR': shared == git('-C', str(BUILD), 'rev-parse', 'HEAD:rora-frontend/src'),
    'trackedBuildCheckoutClean': not git('-C', str(BUILD), 'status', '--porcelain', '--untracked-files=no'),
    'xcodeBuildSucceeded': '** BUILD SUCCEEDED **' in (OUT / 'xcode-build.log').read_text(),
    'all152AssetsEqualStage1': len(assets) == 152 and assets == old['assets'],
    'certificateEqualStage1': sha(OUT / 'certificate0') == old['certificateSha256'],
    'entitlementsEqualStage1': entitlements == old['entitlements'],
    'codesignDeepStrict': True,
}
assert all(checks.values()), checks
write('build.json', {
    'at': at, 'iosSource': SOURCE, 'buildCheckoutSource': RELEASE,
    'nativeTree': native, 'sharedTree': shared,
    'checkGo': {'action': 'ios-build', 'execution': 'imac-mvoc6gio-4k282', 'go': True},
    'profile': 'ordinary signed Debug, existing R4 configuration; build only, no install',
    'siteOrigin': 'https://rorasocial.com', 'checks': checks,
    'identity': {k: identity[k] for k in ['CFBundleIdentifier', 'CFBundleShortVersionString',
                                       'CFBundleVersion', 'RoraWebViewHost']},
    'zipSha256': sha(OUT / 'ordinary.zip'), 'executableSha256': sha(app / 'App'),
    'dylibSha256': sha(app / 'App.debug.dylib'),
    'xcodeLogSha256': sha(OUT / 'xcode-build.log'),
    'carriedBuildGates': '23Oct readiness 17-file census, operations18/18, freeze9603/9603, fixture-absence pass; exact asset/source equality; not rerun',
})

before = read(PRIVATE / 'preservation.json')
after = read(PRIVATE / 'preservation-after.json')
historical = read(STAGE1 / 'phone/preservation-after.json')
stable = {k: before[k] == after[k] for k in
          ['account', 'journalHash', 'rows', 'counts', 'durable', 'push', 'path', 'origin', 'entry']}
assert all(stable.values()), stable
assert before['meStatus'] == after['meStatus'] == 200
assert before['durable']['matchesWorking'] and after['durable']['matchesWorking']
old_rows = {(r['account'], r['type'], r['key']): r for r in historical['rows']}
new_rows = {(r['account'], r['type'], r['key']): r for r in before['rows']}
removed = [r for k, r in old_rows.items() if k not in new_rows]
new_time = datetime.datetime.fromisoformat(before['at'].replace('Z', '+00:00')).timestamp() * 1000
delta = {
    'historicalCounts': historical['counts'], 'removedSinceHistoricalReceipt': len(removed),
    'removedTypes': sorted({r['type'] for r in removed}),
    'allRemovedOlderThanExistingSevenDayTTLAtFreshBaseline': all(r['at'] + 7 * 86400000 < new_time for r in removed),
    'newRowsSinceHistoricalReceipt': sum(k not in old_rows for k in new_rows),
    'remainingRowsUnchangedSinceHistoricalReceipt': all(old_rows[k]['rowHash'] == r['rowHash'] for k, r in new_rows.items() if k in old_rows),
    'interpretation': 'Consistent with recoveryStore.js existing seven-day draft expiry; cause not directly observed. No restoration or data change performed.',
}
installed = read(PRIVATE / 'installed-app.json')['result']
old_install = read(STAGE1 / 'installed-app.json')['result']
assert installed == old_install
assert all(p['ok'] and p['hash'] == old['assets'][p['path']] for p in after['entryProofs'])
write('device.json', {
    'at': at, 'method': 'native screenshot + read-only devicectl and Web Inspector; no native input',
    'releaseSource': RELEASE, 'installedContainerAndMetadataEqualStage1': True,
    'installedIndexAndEntryEqualStage1': after['entryProofs'],
    'installedAssetProof': 'Full152/152 carried from Stage1; index and active entry freshly checked',
    'installedZipSha256Carried': '2217501fd282df0a907dbd5ad8ce6ee05b1a67ffc50f637a820cffcb45eacb06',
    'account': before['account'], 'meStatusBeforeAndAfter': 200,
    'counts': before['counts'], 'rows': len(before['rows']),
    'actionStates': sorted({r['state'] for r in before['rows'] if r['type'] == 'action'}),
    'journalHash': before['journalHash'], 'durable': before['durable'], 'stableChecks': stable,
    'historicalDelta': delta, 'pathBeforeAndAfter': before['path'],
    'focus': before['focus'], 'dialogs': before['dialogs'], 'viewport': before['viewport'],
    'passcodeRequired': read(PRIVATE / 'lock.json')['result']['passcodeRequired'],
    'roraAppState': 4, 'nativeTaps': 0, 'launches': 0, 'installs': 0,
    'captureHashes': {n: sha(PRIVATE / n) for n in ['baseline.png', 'final.png']},
    'privateDataPublished': False,
    'cleanup': {'wdaStopped': True, 'forwardsStopped': True, 'deviceLockHolder': None},
})
print(json.dumps({'buildChecks': checks, 'preservationChecks': stable,
                  'account': before['account'], 'counts': before['counts'],
                  'historicalDelta': delta, 'zipSha256': sha(OUT / 'ordinary.zip')}, indent=2))
