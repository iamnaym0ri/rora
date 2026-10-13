from pathlib import Path
import json,hashlib,subprocess,datetime
here=Path(__file__).resolve().parent
root=here.parents[3]
def read(n): return json.loads((here/n).read_text(encoding='utf-8-sig'))
def sha(p): return hashlib.sha256(Path(p).read_bytes()).hexdigest()
src=read('source-verification.json');build=read('build-receipt.json');install=read('install-receipt.json');before=read('before-install.json');after=read('after-install.json');final=read('after-journey.json');boundary=read('installation-boundary.json');disk=read('install-disk-boundary.json');rest=read('feed-remaining-final.json');friends=read('friends-native-mismatch.json')
R=src['R'];C=src['C'];assert build['sourceSha']==install['sourceSha']==R and build['frontendTree']==src['frontend']
assert install['installed'] and install['signerMatched'] and install['artifact']==build['artifact']
assert sha(build['artifact']['path'])==build['artifact']['sha256'] and build['assets']['apkMatchesSynced']
prior_path=Path('C:/Users/Joshua/projects/rora-android-testing/docs/mobile/product-readiness/c7-2026-10-08/android-install.json')
prior=json.loads(prior_path.read_text(encoding='utf-8-sig'));assert prior['candidate_revision']==7
assert install['previousApkSha256']==prior['installation']['apk_sha256']
assert build['artifact']['signerSha256']==prior['installation']['signer_sha256']
(here/'prior-r7-install.json').write_bytes(prior_path.read_bytes())
for capture in [before,after,final]:
 assert not capture.get('error') and capture['identity']=={'status':200,'accountId':30} and not capture['errors']
 assert capture['session']==before['session'] and capture['package']['firstInstallTime']==before['package']['firstInstallTime']
 for state in [capture['initial'],capture['final']]:
  assert state['durable']['data']['actionRows']==state['legacy']['actionRows']==0
  assert state['durable']['data']['rawSha256']==state['legacy']['rawSha256']==disk['durable']['data']['rawSha256']
 assert not capture['safety']['instrumentation'] and not capture['safety']['editorOpen'] and not capture['safety']['attachmentCount'] and capture['temporaryForwardRemoved']
for capture in [after,final]: assert not capture['messageSendObserved'] and not capture['operationRequestObserved']
assert sha(Path(src['sourceRoot'])/'rora-frontend/android/app/src/main/assets/public'/after['entry']['path'].lstrip('/'))==after['entry']['sha256']
assert after['entry']==final['entry']
assert read('device-settings-before.json')['settings']==read('device-settings-after.json')['settings']
assert rest['result']=='PASS_OBSERVED_WITH_LIMITS' and rest['cleanup']['inert']==0 and not rest['mutations']
k=rest['checks']['comments']['keyboard'];assert k['height']<=(k['visualHeight']-k['keyboard'])/2+2 and k['inputBottom']<=k['visualHeight']-k['keyboard']+2
assert friends['saved'][0]['top']>friends['list']['total']-friends['list']['height'] and friends['list']['top']==0
assert subprocess.check_output(['git','-C',src['sourceRoot'],'status','--porcelain'],text=True).strip()==''
adb=['C:/Users/Joshua/AppData/Local/Android/Sdk/platform-tools/adb.exe','-s','R5GL54K932P']
assert subprocess.check_output(adb+['forward','--list'],text=True).strip()==''
focus=subprocess.check_output(adb+['shell','dumpsys','window'],text=True)
assert any('mCurrentFocus=' in l and 'com.sec.android.app.launcher' in l for l in focus.splitlines())
check={'status':'PASS_INSTALLATION_AND_PREFLIGHT','atUtc':datetime.datetime.now(datetime.timezone.utc).isoformat(),'R':R,'C':C,'revision':8,'build':'pr-19','account':30,'draftRows':after['final']['durable']['data']['draftRows'],'pendingActions':0,'allDraftKeysValuesAndRawJournalMatched':True,'sessionHashMatched':True,'firstInstallTimePreserved':True,'installedApkMatched':True,'packagedWebManifestMatched':True,'loadedEntry':after['entry'],'settingsUnchanged':True,'temporaryForwardsRemoved':True,'instrumentationRemaining':False,'parkedOnHome':True,'physicalJourney':'PARTIAL_FRIENDS_FRACTIONAL_RESTORE_FAIL','ownerAccepted':False,'iosR8Receipt':'Not published on ios/phase-8b-device-testing at ea08013f0c52ad533d3bb77083b4f865474fd8b2; not inferred'}
(here/'preflight-verification.json').write_bytes((json.dumps(check,indent=2)+'\n').encode())
receipt={'schema':'rora-c7-android-install/1','batch':'Feed Batch1','status':'C7_ANDROID_INSTALLED','candidate_revision':8,'candidate_status':'current_at_installation','superseded':False,'recorded_at_utc':check['atUtc'],'R':R,'C':C,'frontend_tree':src['frontend'],'root_tree':src['root'],'client_frontend_tree':src['frontend'],'matching_ios_review':src['reviewPublication'],'frontend_application_runtime_exact_C':True,'frontend_exact_C':True,'frontend_test_only_differences':[],'publish_branch':'android/phase8b-device-testing','build_identifier':'pr-19','build_worktree':{'path':src['sourceRoot'],'head':R,'complete_checkout':True,'tracked_files':src['trackedFiles'],'runtime_clean':True},'build':build,'installation':dict(install,build_identifier='pr-19',apk_sha256=build['artifact']['sha256'],signer_sha256=build['artifact']['signerSha256'],installed_apk_pulled_and_hash_matched=True,web_manifest_sha256=build['assets']['apkDigest'],web_files=159,uninstalled=False,app_data_cleared=False,method='adb install -r',signing_limit='Existing Android debug signer; store distribution signing not certified'),'data_preservation':{'preserved':True,'account_before':30,'account_after':30,'session_preserved':True,'first_install_time_preserved':True,'draft_rows_before':6,'draft_rows_preserved':6,'draft_key_value_hashes_matched':True,'recovery_action_rows_before':0,'recovery_action_rows_after':0,'pending_action_migration':'NOT_APPLICABLE_NONE_EXISTED','private_copies_removed':True},'safe_boundary':boundary,'preflight':check,'physical_acceptance':{'status':'PARTIAL_WITH_OPEN_FRIENDS_FINDING','finding':'AND-R8-FRIENDS-01: valid saved fractional scroll 10.311111450195312 exceeds integer range 10; returned at0. Retained exact R8; not fixed.','evidence':'docs/reports/feed-batch1/r8-android-install/feed-journey.json','remaining_checks':'feed-remaining-final.json','owner_accepted':False},'supersedes':{'candidate_revision':7,'R':prior['R'],'build_identifier':'pr-18','preserved_receipt':'docs/mobile/product-readiness/c7-2026-10-08/history/android-install-revision-7.json'},'report':'docs/reports/feed-batch1/r8-android-install/report.md','evidence':'docs/reports/feed-batch1/r8-android-install','production_changes':False,'collector':False,'agent_generated_social_write':False,'notification_clarification':'Verse-owned comments belong to native Verse notifications and same-event Overview; absence of generic Main event is expected. Native delivery/aggregate unverified. Existing generic route mismatch and pagination gaps deferred; see verse-activity-follow-up.md.'}
(here/'android-install.json').write_bytes((json.dumps(receipt,indent=2)+'\n').encode())
print(json.dumps(check))
