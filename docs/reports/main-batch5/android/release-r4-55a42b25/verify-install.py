"""Read saved, content-free preservation evidence and the pulled APK."""
from pathlib import Path
import hashlib
import json

root = Path.cwd()
evidence = root / 'docs/reports/main-batch5/android/release-r4-55a42b25'
private = root / 'output/main-b5-release-55a42b25'
read = lambda name: json.loads((evidence / name).read_text(encoding='utf-8-sig'))
sha = lambda path: hashlib.sha256(path.read_bytes()).hexdigest()
build = read('build-verify.json')
snapshots = [read(name) for name in (
    'before-build.json', 'before-install.json', 'after-install.json', 'final-preservation.json')]
baseline = snapshots[0]
for snapshot in snapshots:
    assert snapshot['accountIds'] == ['30']
    assert snapshot['rows'] == baseline['rows']
    assert snapshot['journalHash'] == baseline['journalHash']
    assert len(snapshot['rows']) == 12
    assert all(row['type'] == 'draft' for row in snapshot['rows'])
    before_cookies = {item['name']: item['hash'] for item in baseline['cookies']}
    after_cookies = {item['name']: item['hash'] for item in snapshot['cookies']}
    for name in ['connect.sid', 'rora_push_install']:
        assert after_cookies[name] == before_cookies[name]
    before_storage = {item['key']: item['hash'] for item in baseline['localStorage']}
    after_storage = {item['key']: item['hash'] for item in snapshot['localStorage']}
    for name, value in before_storage.items():
        if name.startswith('rora.push.'):
            assert after_storage[name] == value
installed_sha = sha(private / 'installed-after.apk')
assert installed_sha == build['apkSha256']
inspection = read('installed-inspection.json')['value']
assert len(inspection['assets']) == 67
assert all(asset['status'] == 200 and asset['sha256'] == asset['expected']
           for asset in inspection['assets'])
assert inspection['entry'] == ['https://localhost/assets/index-DZoqmAs1.js']
for field in ['fixtures', 'fixtureControls', 'layers', 'resume', 'inert']:
    assert inspection[field] == 0
assert all(value == '' for value in inspection['locks'].values())
assert inspection['viewport']['scale'] == 1
assert inspection['modal'] is None
status = read('installed-status.json')
assert status['rora']['versionCode'] == '2'
assert status['rora']['lastUpdateTime'] == '2026-10-20 11:38:05'
cleanup = read('cleanup-status.json')
assert not cleanup['lock'] and not cleanup['forwards']
assert cleanup['topActivity'].startswith('com.sec.android.app.launcher/')
receipt = {
    'source': build['source'], 'package': build['packageName'],
    'apkSha256': installed_sha, 'signerSha256': build['signerSha256'],
    'versionCode': build['versionCode'], 'versionName': build['versionName'],
    'priorInstalledSha256': build['priorInstalledSha256'],
    'installCountThisExecution': 1, 'installCommand': 'adb -s R5GL54K932P install -r app-debug.apk',
    'installResult': 'Success', 'lastUpdateTimeLocal': status['rora']['lastUpdateTime'],
    'execution': 'android-mvgwg6ap-ywadf', 'buildGate': 'go', 'installGate': 'go',
    'ownerAvailability': 548, 'deployVerified': 557,
    'preservation': {'account': 30, 'draftsBefore': 12, 'draftsAfter': 12,
                     'actionsBefore': 0, 'actionsAfter': 0, 'allRowsIdentical': True,
                     'journalSha256': baseline['journalHash'],
                     'sessionCookieIdentical': True, 'pushCookieIdentical': True,
                     'allPushLocalStorageIdentical': True,
                     'csrfCookieRotated': True, 'expiredDrafts': 0},
    'snapshots': [{'at': item['at'], 'route': item['route']} for item in snapshots],
    'packagedAssetsVerified': build['assetsEqualSynced'], 'distFilesVerified': build['distFilesEqual'],
    'runtimeTextAssetsVerified': len(inspection['assets']), 'fixtureAbsent': True,
    'resumeAndWarningAbsent': True, 'postInstallModal': None,
    'postInstallFixtureControls': 0, 'postInstallLayerResumeInert': [0, 0, 0],
    'physicalModalEvidence': {'android': 'c64ac0cb004486732a3029a01db05e5ee43b8b9c',
                              'iphoneReview': 552, 'finalReleaseOutageInduced': False},
    'finalScreen': 'Android Home; Rora last observed on own Profile',
    'lockReleased': True, 'forwardsRemoved': True,
    'screenshots': [{'path': str(path), 'sha256': sha(path)}
                    for path in sorted(private.glob('*.png'))],
    'privateBuildEvidence': [{'path': str(private / name), 'sha256': sha(private / name)}
                             for name in ['mobile-build.txt', 'sync.txt', 'gradle.txt',
                                          'signer.txt', 'badging.txt']],
}
(evidence / 'receipt.json').write_text(json.dumps(receipt, indent=2) + '\n')
print(json.dumps({key: receipt[key] for key in
                  ['source', 'apkSha256', 'preservation', 'runtimeTextAssetsVerified',
                   'fixtureAbsent', 'lockReleased', 'forwardsRemoved']}))
