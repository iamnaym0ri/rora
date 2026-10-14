from pathlib import Path
import datetime, hashlib, json, subprocess, zipfile

here=Path(__file__).resolve().parent
def read(name): return json.loads((here/name).read_text(encoding='utf-8-sig'))
before,after,final=[read(n) for n in ['before-install.json','after-install.json','final-preflight.json']]
build,install,source,boundary=[read(n) for n in ['build-receipt.json','install-receipt.json','source-verification.json','installation-boundary.json']]
disk=read('final-disk-boundary.json')
for entry in [before,after,final]:
    assert not entry.get('error') and not entry['errors']
    assert entry['identity']=={'status':200,'accountId':30}
    assert entry['session']==before['session'] and entry['session']['fingerprints']
    for state in [entry['initial'],entry['final']]:
        assert state['legacy']['rawSha256']==state['durable']['data']['rawSha256']==before['final']['legacy']['rawSha256']
        assert state['legacy']['draftRows']==10 and state['legacy']['actionRows']==0
    assert not entry['messageSendObserved'] and not entry['operationRequestObserved']
    assert not entry['safety']['instrumentation'] and not entry['safety']['editorOpen'] and not entry['safety']['attachmentCount']
assert before['package']['firstInstallTime']==after['package']['firstInstallTime']==final['package']['firstInstallTime']
assert disk['status']=='PASS_STORED_STATE_LIVE_CHECK_REQUIRED' and disk['privateCopiesRemoved']
assert disk['durable']['data']['rawSha256']==before['final']['legacy']['rawSha256']
assert read('settings-before.json')['settings']==read('settings-after.json')['settings']
assert install['installed'] and install['sourceSha']==build['sourceSha']==source['R']
assert install['signerMatched'] and install['artifact']['sha256']==build['artifact']['sha256']
assert install['previousApkSha256']=='47178d506d71a17379393380b59a01264a0ddbaeec4730370bd610dcbe603ac0'
assert after['entry']==final['entry']
with zipfile.ZipFile(build['artifact']['path']) as z:
    digest=hashlib.sha256(z.read('assets/public'+after['entry']['path'])).hexdigest()
    assert digest==after['entry']['sha256']
friends=read('friends-journey.json');grips=read('grips.json');inbox=read('inbox.json');comments=read('comments-resume.json')
assert friends['error']=='AssertionError [ERR_ASSERTION]: Unexpected non-read API action'
assert friends['cleanup']['focusLabel']=='Open Friends Corner' and friends['cleanup']['inert']==0
assert friends['checks']['initial']['height']==friends['checks']['initial']['total']==206
assert friends['before']['drafts']==friends['after']['drafts'] and friends['after']['actions']==0
expected_lifecycle=['/rora/main/pullUser','/rora/realtime/v1/subscriptions','/rora/main/presence/heartbeat']
assert all(r['method']=='POST' and r['path'] in expected_lifecycle for r in friends['mutations'])
assert not friends['errors']
assert grips['checks']['resultAreaDidNotDismiss'] and grips['checks']['searchDismissed']
assert inbox['result']==comments['result']=='PASS_OBSERVED_WITH_LIMITS'
assert comments['checks']['keyboard']['cover']==358
assert abs(comments['checks']['keyboard']['innerHeight']-358-comments['checks']['keyboard']['footer']['bottom']-8)<1
assert all(r['rect']['bottom']<=comments['checks']['keyboard']['body']['bottom'] for r in comments['checks']['keyboard']['rows'])
assert read('font-status.json')['nativeTitleFamilyLoaded']
cleanup=read('cleanup.json');assert cleanup['removedOwnApkScratch'] and not cleanup['temporaryForwards']
adb=['C:/Users/Joshua/AppData/Local/Android/Sdk/platform-tools/adb.exe','-s','R5GL54K932P']
assert not subprocess.check_output(adb+['forward','--list']).strip()
focus=subprocess.check_output(adb+['shell','dumpsys','window'],text=True)
assert any('mCurrentFocus=' in line and 'com.sec.android.app.launcher' in line for line in focus.splitlines())
assert not subprocess.check_output(['git','-C','C:/rw/feedr10','status','--porcelain']).strip()
receipt={
 'schema':'rora-android-delivery/1','atUtc':datetime.datetime.now(datetime.timezone.utc).isoformat(),
 'revision':10,'build':'pr-21','R':source['R'],'C':source['C'],'S3':source['S3'],'trees':source['trees'],
 'operativeHandoffPublication':source['publication'],'apiDeployment':'dc6463c5-fd23-422d-9fe5-2532c212f4b4',
 'installation':'PASS','preflight':'PASS','deviceObservation':'PARTIAL_TWO_OPEN_FEED_FINDINGS',
 'installedAtUtc':install['installedAtUtc'],'artifact':build['artifact'],'webAssets':build['assets'],'runningEntry':after['entry'],
 'account':30,'sessionPreserved':True,'signingPreserved':True,'firstInstallTimePreserved':True,
 'draftRecordsPreserved':10,'allJournalAndPerDraftHashesPreserved':True,'pendingActions':0,
 'freshBoundary':boundary,'inPlace':True,'uninstallOrDataClear':False,'ownerWalkthroughInterrupted':False,
 'physicalChecks':{'friendsFit':'PASS_2_STATIC_ROWS_206PX_ZERO_OVERFLOW','friendsBackAndDismissalFocus':'PASS_LIVE_SHEET_CURRENT_OPENER',
   'searchInboxGrips':'PASS_MATCHED_104x36_NATIVE_UPWARD_DISMISS','searchContentIsolation':'PASS',
   'inboxModalIsolation':'PASS_38_INERT_NODES_RESTORED_TO_ZERO','keyboard':'PASS_8PX_INTENTIONAL_PADDING_TWO_EXISTING_ROWS_VISIBLE',
   'commentDetents':'PASS_HALF_FULL_HALF_DISMISS_NATIVE_GESTURES_CONTENT_ISOLATED',
   'verseTitleFont':'PASS_CONFIGURED_PLAYWRITE_IS_LOADED','androidTapHighlight':'PASS_COMPUTED_TRANSPARENT',
   'avatars':'OPEN_AND_R10_AVATAR_01','commentHierarchy':'OPEN_AND_R10_TYPE_01'},
 'openFindings':[
   {'id':'AND-R10-AVATAR-01','status':'OPEN','evidence':'avatar-trace.json','finding':'Two existing Aesthetic persona avatar URLs fail net::ERR_NAME_NOT_RESOLVED at tsghhaohnxlbdsrawsbc.supabase.co; present images remain naturalWidth 0. No Main avatar substitution or URL rewriting performed.','nextOwner':'Server: trace canonical persona media provenance/host and authorized resolver; Android retains rendering follow-up ownership.'},
   {'id':'AND-R10-TYPE-01','status':'OPEN','evidence':'avatar-trace.json','finding':'Verse-owned StandardComment uses non-link author p: computed 12.8px/500 against 14.4px/400 body. Larger avatar 40px passes but requested name hierarchy does not.','nextOwner':'Android: shared CSS specificity/non-link author correction, iMac exact-source review before future combined delivery.'}
 ],
 'limitations':friends['limitations']+[
   'No Reader/Showcase native work in bounded loaded feed; preview/native avatar physical checks retain isolated review evidence.',
   'Two existing Aesthetic comments: no live comment submission/retry/Cancel, permission fault, account switch or new fixture. C01 hidden correctness carries matching independent review.',
   'No physical large-text, reduced-motion or assistive-technology certification; adaptive exceptions retain source evidence.',
   'Notification delivery/Overview/pagination and other deferred obligations remain open.',
   'This receipt verifies Android only. Server must reconcile the independent iOS receipt; overall Batch2 product completion is not claimed.'
 ],
 'cleanup':{'phone':'Android Home','temporaryForwardsRemoved':True,'privateDatabaseCopiesRemoved':True,'ownApkScratchRemoved':True,'nativeSettingsUnchanged':True,'pendingInstrumentation':False},
 'ownerCanRecheckAndroid':True,'ownerAcceptance':'NOT_CERTIFIED','noAgentSocialWrites':True,
 'carriedReviews':{'client':'6e30f60269090f61f57121a1219c7496056905de','backend':'82cd6e07a3cfe49e119de239a13a9dd19546cc76'},
 'report':'docs/reports/feed-batch2/r10-android-install/report.md'
}
(here/'delivery-receipt.json').write_text(json.dumps(receipt,indent=2)+'\n',encoding='utf-8')
print(json.dumps({k:receipt[k] for k in ['R','installation','preflight','deviceObservation','draftRecordsPreserved','pendingActions','ownerCanRecheckAndroid']}))
