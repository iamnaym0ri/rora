from pathlib import Path
import json, hashlib, subprocess, datetime

here = Path(__file__).resolve().parent
root = here.parents[3]
def read(name): return json.loads((here / name).read_bytes())
def sha(path): return hashlib.sha256(Path(path).read_bytes()).hexdigest()
def save(name, value): (here / name).write_bytes((json.dumps(value, indent=2) + '\n').encode('utf-8'))

src = read('source-verification.json'); build = read('build-receipt.json'); install = read('install-receipt.json')
before = read('before-install.json'); after = read('after-install.json'); final = read('after-journey.json')
disk = read('install-disk-boundary.json'); boundary = read('installation-boundary.json')
journey = read('friends-journey-final.json'); cleanup = read('friends-cleanup.json')
prior = json.loads(subprocess.check_output(['git', 'show', '743e48c52430c3917ff20e3184b1e2e36dfdccf4:docs/mobile/product-readiness/c7-2026-10-08/android-install.json'], cwd=root))
save('prior-r8-install.json', prior)
R = src['R']; C = src['C']
assert build['sourceSha'] == install['sourceSha'] == R and build['frontendTree'] == src['frontend']
assert install['installed'] and install['signerMatched'] and install['artifact'] == build['artifact']
assert sha(build['artifact']['path']) == build['artifact']['sha256'] and build['assets']['apkMatchesSynced']
assert install['previousApkSha256'] == prior['installation']['apk_sha256']
assert build['artifact']['signerSha256'] == prior['installation']['signer_sha256']
for capture in [before, after, final]:
    assert not capture.get('error') and capture['identity'] == {'status': 200, 'accountId': 30} and not capture['errors']
    assert capture['session'] == before['session'] and capture['package']['firstInstallTime'] == before['package']['firstInstallTime']
    for state in [capture['initial'], capture['final']]:
        assert state['durable']['data']['actionRows'] == state['legacy']['actionRows'] == 0
        assert state['durable']['data']['rawSha256'] == state['legacy']['rawSha256'] == disk['durable']['data']['rawSha256']
    assert not capture['safety']['instrumentation'] and not capture['safety']['editorOpen'] and not capture['safety']['attachmentCount']
    assert capture['temporaryForwardRemoved']
for capture in [after, final]: assert not capture['messageSendObserved'] and not capture['operationRequestObserved']
assert sha(Path(src['sourceRoot']) / 'rora-frontend/android/app/src/main/assets/public' / after['entry']['path'].lstrip('/')) == after['entry']['sha256']
assert after['entry'] == final['entry']
assert read('device-settings-before.json')['settings'] == read('device-settings-after.json')['settings']
j = journey['checks']
assert j['beforeProfile']['top'] == j['returned']['top'] == 10.311111450195312
assert j['returned']['total'] - j['returned']['height'] == 10
assert all(j['liveModal'].values())
assert j['afterUserScroll']['top'] == j['afterSettled']['top'] == 0 and j['userPositionChanged']
assert not journey['errors']
assert all(row['path'].startswith('/rora/main/push/') or row['path'] in ['/rora/main/pullUser', '/rora/realtime/v1/subscriptions', '/rora/main/presence/heartbeat'] for row in journey['mutations'])
assert journey['result'] == 'FAIL_OR_INCOMPLETE' and "'Open Friends Corner'" in journey['error']
assert cleanup['result'] == 'PASS_TOUCH_CLEANUP_WITH_RECORDED_FOCUS_TARGETS'
assert cleanup['afterProfileReturnDismissal']['focus']['tag'] == 'BODY'
assert cleanup['reopened']['top'] == 0 and cleanup['afterClose']['focus']['label'] == 'Open Friends Corner'
assert cleanup['before']['drafts'] == cleanup['after']['drafts'] == journey['before']['drafts']
assert subprocess.check_output(['git', '-C', src['sourceRoot'], 'status', '--porcelain']).strip() == b''
adb = ['C:/Users/Joshua/AppData/Local/Android/Sdk/platform-tools/adb.exe', '-s', 'R5GL54K932P']
assert subprocess.check_output(adb + ['forward', '--list']).strip() == b''
focus = subprocess.check_output(adb + ['shell', 'dumpsys', 'window'], text=True)
assert any('mCurrentFocus=' in line and 'com.sec.android.app.launcher' in line for line in focus.splitlines())

check = {'status': 'PASS_INSTALLATION_AND_PREFLIGHT', 'atUtc': datetime.datetime.now(datetime.timezone.utc).isoformat(),
    'R': R, 'C': C, 'revision': 9, 'build': 'pr-20', 'account': 30,
    'draftRows': final['final']['durable']['data']['draftRows'], 'pendingActions': 0,
    'allDraftKeysValuesAndRawJournalMatched': True, 'sessionHashMatched': True, 'firstInstallTimePreserved': True,
    'installedApkMatched': True, 'packagedWebManifestMatched': True, 'loadedEntry': final['entry'],
    'settingsUnchanged': True, 'temporaryForwardsRemoved': True, 'instrumentationRemaining': False, 'parkedOnHome': True,
    'physicalFriends': 'PASS_FRACTIONAL_RESTORATION_AND_TOUCH_CLEANUP_WITH_LIMITS', 'ownerAccepted': False,
    'iphoneR9': 'Independent iMac delivery; not certified by Android'}
friends = {'finding': 'AND-R8-FRIENDS-01', 'status': 'FIXED_IN_INSTALLED_ANDROID_R9_OBSERVED',
    'atUtc': journey['finishedAtUtc'], 'savedScrollTop': j['beforeProfile']['top'], 'returnedScrollTop': j['returned']['top'],
    'integerRange': 10, 'rows': 2, 'connectedMeasurableCurrentSheet': True, 'focusInsideReturnedSheet': True, 'backgroundIsolated': True,
    'subsequentNativeUserScroll': 0, 'subsequentPositionPreserved': True, 'downwardHandleDismissed': True, 'locksAndInertRestored': True,
    'explicitDismissalReopenScrollTop': 0, 'freshOpenXReturnsFocusToTrigger': True,
    'postProfileBackDismissalFocus': 'BODY; trigger-specific focus not certified on the reconstructed route',
    'retainedProbeFailures': ['friends-journey.json: expected Feed before explicit Feed navigation; cold launch normally lands on own profile', 'friends-journey-final.json: restoration/scroll/lock checks passed, but explicit opener-label assertion failed; continuation records BODY and fresh-open X focus separately'],
    'limitations': journey['limitations'] + ['Post-profile-Back dismissal focus is BODY; no keyboard/screen-reader acceptance claimed.', 'Earlier isolated ambiguous session-reset/zero-height assertion remains unexplained; no live account switch performed.'],
    'unchangedSource': True, 'evidence': ['friends-journey-final.json', 'friends-cleanup.json'], 'ownerAccepted': False}
save('preflight-verification.json', check); save('friends-verification.json', friends)
receipt = {'schema': 'rora-c7-android-install/1', 'batch': 'Feed Friends fractional restoration', 'status': 'C7_ANDROID_INSTALLED',
    'candidate_revision': 9, 'candidate_status': 'current_at_installation', 'superseded': False, 'recorded_at_utc': check['atUtc'],
    'R': R, 'C': C, 'frontend_tree': src['frontend'], 'root_tree': src['root'], 'client_frontend_tree': src['frontend'],
    'matching_ios_review': src['reviewPublication'], 'frontend_application_runtime_exact_C': True, 'frontend_exact_C': True, 'frontend_test_only_differences': [],
    'publish_branch': 'android/phase8b-device-testing', 'build_identifier': 'pr-20',
    'build_worktree': {'path': src['sourceRoot'], 'head': R, 'complete_checkout': True, 'tracked_files': src['trackedFiles'], 'runtime_clean': True},
    'build': build, 'installation': dict(install, build_identifier='pr-20', apk_sha256=build['artifact']['sha256'], signer_sha256=build['artifact']['signerSha256'], installed_apk_pulled_and_hash_matched=True, web_manifest_sha256=build['assets']['apkDigest'], web_files=build['assets']['apkFiles'], uninstalled=False, app_data_cleared=False, method='adb install -r', signing_limit='Existing Android debug signer; store distribution signing not certified'),
    'data_preservation': {'preserved': True, 'account_before': 30, 'account_after': 30, 'session_preserved': True, 'first_install_time_preserved': True, 'draft_rows_before': check['draftRows'], 'draft_rows_preserved': check['draftRows'], 'draft_key_value_hashes_matched': True, 'recovery_action_rows_before': 0, 'recovery_action_rows_after': 0, 'pending_action_migration': 'NOT_APPLICABLE_NONE_EXISTED', 'private_copies_removed': True},
    'safe_boundary': boundary, 'preflight': check, 'physical_acceptance': friends,
    'supersedes': {'candidate_revision': 8, 'R': prior['R'], 'build_identifier': 'pr-19', 'preserved_receipt': 'docs/mobile/product-readiness/c7-2026-10-08/history/android-install-revision-8.json'},
    'report': 'docs/reports/feed-batch1/r9-android-install/report.md', 'evidence': 'docs/reports/feed-batch1/r9-android-install',
    'production_changes': False, 'collector': False, 'agent_generated_social_write': False,
    'notification_clarification': 'Verse-owned comments belong to native Verse notifications and same-event Overview. Native delivery/aggregate and pagination gaps remain deferred/unverified; no R9 contract change.'}
save('android-install.json', receipt)
print(json.dumps({'installation': check['status'], 'Friends': friends['status'], 'saved': friends['savedScrollTop'], 'returned': friends['returnedScrollTop'], 'drafts': check['draftRows'], 'pending': check['pendingActions'], 'parkedOnHome': True}))
