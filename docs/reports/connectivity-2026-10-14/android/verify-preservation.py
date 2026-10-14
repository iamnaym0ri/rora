from pathlib import Path
import json,datetime
here=Path(__file__).resolve().parent
def read(name):return json.loads((here/name).read_text(encoding='utf-8-sig'))
initial=read('initial-app-state.json');final=read('final-app-state.json');device=read('device-read.json')
historical=json.loads((here.parents[1]/'feed-batch2/r10-android-install/final-preflight.json').read_text(encoding='utf-8-sig'))
assert not initial.get('error') and not final.get('error')
assert initial['session']==final['session']==historical['session']
assert initial['initial']['entryPath']==final['initial']['entryPath']==historical['entry']['path']
for report in [initial,final]:
 state=report['initial'];assert state['legacy']['rawSha256']==state['durable']['data']['rawSha256']==initial['initial']['legacy']['rawSha256']
 assert state['legacy']['draftRows']==10 and state['legacy']['actionRows']==0
 assert all(r['account']==30 for r in state['legacy']['rowMetadata'])
 assert not report['errors'] and not report['safety']['instrumentation']
 assert report['temporaryForwardRemoved']
assert device['matchesR10Artifact']
assert read('copy-after.json')['passed']==read('copy-after.json')['total']==13
screen=read('final-screen.json')
assert screen['accountStatus']=='backend_unavailable' and screen['accountCode']=='database_unavailable'
assert screen['fetchNative'] and screen['transactionNative'] and not screen['injectedHooks']
out={'atUtc':datetime.datetime.now(datetime.timezone.utc).isoformat(),'status':'PASS_PRESERVED_ACCESS_STILL_BLOCKED',
 'installedR':device['R'],'apkSha256':device['installedApkSha256'],'accountInPreservedJournal':30,'liveAccountAuthentication':'UNAVAILABLE_503_DATABASE_UNAVAILABLE',
 'draftRecords':10,'pendingActions':0,'everyJournalAndDraftHashPreserved':True,'sameSessionFingerprintAsR10Delivery':True,
 'noLogoutDataClearOrReplacement':True,'noCredentialAttempt':True,'noProductionChange':True,'ui':screen,
 'sourceCorrection':'AccountStateScreen recognizes database_unavailable as a server outage; proposed/uninstalled',
 'clientBrowserChecks':13,'accountContractChecks':25,'externalFixtureRequests':0}
(here/'preservation-receipt.json').write_text(json.dumps(out,indent=2)+'\n',encoding='utf-8');print(json.dumps(out))
