"""Reconcile retained evidence only; never contacts or changes either phone."""
from pathlib import Path
import datetime,json,hashlib,subprocess
E=Path(__file__).resolve().parent
def read(n):return json.loads((E/(n+'.json')).read_text())
def write(n,v):(E/(n+'.json')).write_text(json.dumps(v,indent=2)+'\n')
R='8de78a8b100e91055ed02401c9864bdb53af21c2';C='5d8e78da4ccc2918678b1d188a42be6913d9bd04';S='79b56524cfd64e52d574a683a9f42fef4a7175e9'
source=read('exact-source');installation=read('installation');boundary=read('boundary-preflight');first=read('first-launch-preflight');final=read('final-preflight');before=read('before-install-persisted');after=read('before-first-launch-persisted')
assert source['R']==installation['R']==R and installation['C']==C
assert installation['inPlace'] and not installation['uninstallOrStorageClear']
assert source['frontend']=='21ff1fa264ff690d8ca5dbef0718e01e0a9a778f' and source['backend']=='42a5b36b0708e8428afd36fa468943a7db7401fe'
assert all(snapshot['hashes']==boundary['hashes'] for snapshot in [before,after,first,final])
assert before['rows']==after['rows']
for snapshot in [boundary,first,final]:
 assert snapshot['account']==boundary['account']==28 and snapshot['meStatus']==200
 assert snapshot['durable']['matchesWorking'] and snapshot['working']['journal']['rows']==boundary['working']['journal']['rows']
 for store in ['working','durable']:
  assert snapshot[store]['journal']['actions']==snapshot[store]['journal']['mutations']==0
  assert not snapshot[store]['journal']['unknownTypes']
 assert not snapshot['activeIsEditable'] and not snapshot['visibleDialogs'] and not snapshot['openingGate'] and not snapshot['storageError']
assert final['path']=='/main/feed' and len(final['diagnosticKeys'])==1 and final['diagnosticKeys'][0].startswith('__wi_')
for snapshot in [before,after]:assert snapshot['pendingActions']==snapshot['pendingMutations']==0 and not snapshot['unknownTypes'] and snapshot['durableSerializedRecordContainsExactWorkingJournal']
stable=lambda rows:[{k:v for k,v in row.items() if k!='expires'} for row in rows]
session_before=read('session-before')['session'];session_after=read('session-after')['session'];assert len(session_before)==len(session_after)==1 and stable(session_before)==stable(session_after)
assert all(read('signing-equivalence')['checks'].values())
web=read('installed-web');assert web['R']==R and web['allExact'] and web['filesChecked']==len(read('web-files'))==159
native=read('native-bridge');assert native['R']==R and native['methodRegistered'] and native['result']['noNetworkPath'] is False and native['elapsedMs']<1000
app=read('device-app-identity');assert app['after']['url']==installation['installResult']['installedApplications'][0]['installationURL']
for key in ['bundleIdentifier','bundleVersion','version']:assert app['before'][key]==app['after'][key]
pre=read('preinstall-api');assert pre['pass'] and pre['journalUnchanged'] and pre['account']==28 and len(pre['comments'])==3 and not pre['missingRecipes']
assert all(x['status']==200 for x in pre['reads']) and pre['recipients']['noDuplicateIds'] and len(pre['media'])==2
assert all(m['status']==200 and m['decoded'] for m in pre['media'])
normal=read('feed-authenticated-path');assert all(row['status']==200 for row in normal['results']) and normal['results'][0]['account']==28 and normal['results'][1]['acceptedAll']
assert normal['ui']['feedVisible'] and normal['ui']['cards']>0 and not normal['ui']['accountGate'] and not normal['ui']['serviceModal']
geometry=read('feed-overlay-geometry');assert geometry['journalUnchanged'] and geometry['dialogs']==geometry['inert']==0
for surface in ['search','inbox']:
 row=geometry[surface];assert row['handle']['width']==104 and row['handle']['height']==36 and row['bar']['width']==42 and row['bar']['height']==3 and row['belowHandle']==1
comments=read('feed-comments-observation');assert len(comments['recipes'])==3 and not comments.get('error') and comments['cleanup']['journalUnchanged']
for row in comments['recipes']:
 assert row['loadingObserved'] and row['loading']['spinner'] and row['loading']['accessibleLabel'] and not row['loading']['visibleLoadingText']
 assert row['editor']['background']=='rgb(0, 0, 0)' and row['editor']['replyAndDeleteHidden'] and row['editor']['cancelPreservedOriginal'] and row['editor']['withinBody']
 assert row['focusReturned'] and row['typography']['fontStatus']=='loaded'
reply=next(row for row in comments['recipes'] if row['recipe']=='reader')['replies'];assert reply['initiallyCollapsed'] and reply['expanded'] and reply['collapsed'] and reply['anchorDrift']<=1
share=read('share-observation');assert not share.get('error') and share['repeatedPrefixSearch']['results']==1 and share['repeatedPrefixSearch']['noError'] and share['focusReturned'] and share['cleanup']['journalUnchanged']
assert share['header']['background']=='rgb(0, 0, 0)' and share['header']['leftTopHitInsideHeader'] and share['header']['rightTopHitInsideHeader']
media=read('settled-media-picker');assert not media.get('error') and len(media['avatars'])==2
assert sorted((a['naturalWidth'],a['naturalHeight']) for a in media['avatars'])==[(514,483),(736,736)]
assert all(a['state']=='ready' and a['opacity']=='1' and a['visibility']=='visible' and a['rect']['width']==a['rect']['height']==40 for a in media['avatars'])
assert all(media['visiblePicker'][k] for k in ['firstFourFullyVisible','searchVisible','internalOverflow','fifthReachable']) and media['cleanup']['journalUnchanged']
caret=read('caret-observation');assert caret['observed'] and caret['journalUnchanged'] and caret['inspectorClosed'];assert all(sample['textLength']==0 and sample['selection']==[0,0] for sample in caret['samples'])
android=read('server/android-delivery-receipt');assert android['R']==R and android['C']==C and android['S']==S and all(android[k]=='PASS' for k in ['installation','preflight','preservation'])
preservation={'pass':True,'account':boundary['account'],'draftReplyRows':len(before['rows']),'pendingActions':0,'pendingMutations':0,'unknownRecordTypes':[], 'allFiveStorageHashesIdenticalAcrossFiveBoundaries':True,'allRowsPreserved':True,'workingAndDurableMatch':True,'sessionFingerprintAndSecurityAttributesPreserved':True,'rollingExpiryChanged':session_before[0]['expires']!=session_after[0]['expires'],'signingPreserved':True,'recoverySha256':boundary['working']['hash'],'freshBoundaryAt':boundary['at'],'finalBoundaryAt':final['at'],'rawDraftTextOrCookieValuesPublished':False,'historicalCountsUsedAsBoundary':False}
write('preservation',preservation)
installation['postLaunchPreflight']='PASS';write('installation',installation)
receipt={'schema':'rora-ios-feed-batch3-r12-delivery/1','atUtc':datetime.datetime.now(datetime.timezone.utc).isoformat(),'R':R,'C':C,'S':S,'revision':12,'root':source['root'],'frontend':source['frontend'],'backend':source['backend'],'shared':source['shared'],'handoffPublication':'d6ead156eb56a165bf114b8c0f9a8e927996acb8','apiDeployment':'4d2327da-13f7-48a8-9759-23fa5f62a704','installation':'PASS','preflight':'PASS','preservation':preservation,'affectedChecks':'PASS_WITH_RECORDED_LIMITS','webFilesVerified':web['filesChecked'],'debugExecutableSha256':read('debug-artifact')['app']['binarySha256'],'debugZipSha256':read('debug-package')['sha256'],'nativeBridge':{'result':native['result'],'elapsedMs':native['elapsedMs']},'preinstallAuthenticatedAllThreeRecipes':'PASS','preinstallRecipientContinuation':'PASS four plus one, no duplicate IDs','authorizedOriginalAvatarBytesAndInstalledRendering':'PASS both originals, actual current session, 40px visible protected images','phoneReturnedOn':final['path'],'ownerNaturalIphoneRecheckReady':True,'androidReceiptConsumed':'69b976adf2b606b79376ca0a9f12d830b65f8ff0','bothPlatformReceiptsReportSameR':True,'serverFinalConsolidation':'PENDING_SERVER_CONSUMPTION_OF_THIS_RECEIPT','ownerAcceptance':'PENDING','limits':['Initial native caret paint remains unverified; no fix claimed. Inspector focus did not open software keyboard; no characters entered.','Controls activated through Web Inspector, not trusted physical taps/swipes. Real keyboard/IME/enlarged-text/accessibility proof is carried, not recertified.','No live social sends, edits, deletes or shares. Edit Save/edited refresh, reply excerpt and uncertain recovery/access-loss proof remain isolated; three existing editors and Reader reply collapse were observed read-only.','0/1/4 and larger recipient counts beyond current five carry isolated proof; no real destination send certified.','159-resource inspector transport timed out after computation; retained completed comparison recovered without rescanning.','Initial profile-route and mid-loading media samples are retained; settled Feed/image follow-ups resolve their observation limits.','One native probe retained a copied R11 label; corrected R12-labelled probe independently rerun.','No extraction/hash of the installed native executable; signed artifact/install chain plus installed web bytes/native bridge verified.','Per-parent reply continuation, Verse notification/Overview integration and store/website obligations remain separate.']}
cleanup=read('cleanup');assert cleanup['privateCopiesRemoved'] and cleanup['temporaryScreenshotRemoved'] and cleanup['inspectorSessionsClosed']
receipt['cleanup']='PASS';receipt['privateInspectionCopiesRemoved']=True
write('delivery-receipt',receipt);write('verification',receipt)
print(json.dumps({'installation':'PASS','preflight':'PASS','preservedRows':len(before['rows']),'bothPlatformReceiptsReportSameR':True}))
