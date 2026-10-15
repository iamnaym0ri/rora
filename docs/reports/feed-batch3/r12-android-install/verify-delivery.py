"""Reconcile retained exact-R12 evidence without more phone operations."""
from pathlib import Path
import json, hashlib, subprocess, datetime
here=Path(__file__).resolve().parent
def read(name): return json.loads((here/name).read_text(encoding='utf-8-sig'))
def write(name,data): (here/name).write_text(json.dumps(data,indent=2)+'\n',encoding='utf-8')
R='8de78a8b100e91055ed02401c9864bdb53af21c2'
source,build,install=map(read,['source-verification.json','build-receipt.json','install-receipt.json'])
before,after,final=map(read,['before-install.json','after-install.json','final-preflight.json'])
disk,near,end=map(read,['initial-disk-boundary.json','install-disk-boundary.json','final-disk-boundary.json'])
api,media,ui,share=map(read,['authenticated-reads.json','native-reads.json','affected-feed.json','share-and-bezel.json'])
assert source['R']==build['sourceSha']==install['sourceSha']==R
assert install['installed'] and install['signerMatched'] and install['artifact']==build['artifact']
assert install['previousApkSha256']=='76d1983f34b78c82c985c2bbf51a72a65bca34cfb5bebcf7ccc76111302eb866'
assert hashlib.sha256(Path(build['artifact']['path']).read_bytes()).hexdigest()==build['artifact']['sha256']
assert build['assets']['apkMatchesSynced'] and build['assets']['apkFiles']==159
assert before['entry']['path']=='/assets/index-C01LpIeq.js'
entry=Path('C:/rw/feedr12/rora-frontend/dist-mobile'+after['entry']['path'])
assert hashlib.sha256(entry.read_bytes()).hexdigest()==after['entry']['sha256']==final['entry']['sha256']
raw=before['final']['legacy']['rawSha256']
for probe in [before,after,final]:
    assert not probe.get('error') and probe['identity']=={'status':200,'accountId':30}
    assert probe['session']==before['session']
    assert probe['package']['firstInstallTime']==before['package']['firstInstallTime']
    for snap in [probe['initial'],probe['final']]:
        for state in [snap['legacy'],snap['durable']['data']]:
            assert state['rawSha256']==raw and state['rows']==state['draftRows']==10 and state['actionRows']==0
            assert state['rowMetadata']==before['final']['legacy']['rowMetadata']
    assert not probe['safety']['instrumentation'] and probe['safety']['keyboardCover']==0
for probe in [disk,near,end]:
    assert probe['privateCopiesRemoved'] and probe['status']=='PASS_STORED_STATE_LIVE_CHECK_REQUIRED'
    for field in ['working','durable']: assert probe[field]['data']['rawSha256']==raw
assert read('settings-before.json')['settings']==read('settings-after.json')['settings']
assert api['result']=='PASS_PRESERVED_SESSION_AUTHENTICATED_READS' and api['reads']['journalUnchanged']
assert media['result']=='PASS_AUTHORIZED_COMMENT_AVATAR_BYTES' and media['reads']['journalUnchanged']
assert len(media['reads']['avatars'])==2 and all(a['status']==200 and a['width']>0 for a in media['reads']['avatars'])
assert ui['native']['value']=={'noNetworkPath':False} and ui['native']['elapsedMs']<1000
assert ui['search']['gripDismissed'] and ui['focusAfterInbox']['liveInboxOpener']
assert ui['finalJournal']['hash']==raw and ui['finalJournal']['pending']==0
assert len(ui['comments']['avatars'])==2 and all(a['natural'][0]>0 and a['rendered']==[40,40] and a['visible'] for a in ui['comments']['avatars'])
assert ui['edit']['cancelWithoutMutation'] and ui['edit']['conflictingActions']==0 and ui['edit']['black']=='rgb(0, 0, 0)'
assert ui['edit']['save']=='rgb(139, 184, 154)' and ui['edit']['cancel']=='rgb(207, 133, 140)'
assert abs(share['search']['wholeBottomRegion']-share['inbox']['wholeBottomRegion'])<1.2
assert share['share']['repeatedPrefixSearch'] and share['share']['scrolled']['headerAboveContent']
assert share['share']['rows']==2 and share['share']['listClient']==share['share']['listScroll']
assert share['share']['keyboard']['field']['bottom']<share['share']['keyboard']['innerHeight']-share['share']['keyboard']['keyboard']
# Preserve both raw incomplete probe receipts. These are measurement-harness
# issues, resolved from retained evidence and exact backend source, not reruns.
assert ui['result']=='CHECK_INCOMPLETE' and 'Target must be visible and unobstructed' in ui['error']
assert share['result']=='CHECK_INCOMPLETE' and 'out.writes.every' in share['error']
assert share['writes']==[{'method':'POST','path':'/rora/main/push/installations'},{'method':'POST','path':'/api/share/canonical'}]
controller=Path('C:/rw/feedr12/backend-logic/shareArch/shareController.js').read_text(encoding='utf-8')
canonical=controller.split('apiRouter.post("/canonical"',1)[1].split('export default',1)[0]
assert 'buildCanonicalUrl({ type, id, slug:' in canonical and 'res.status(200).json({ ok: true, canonicalUrl })' in canonical
assert 'await' not in canonical and 'supabase' not in canonical
for probe in [ui,share]:
    assert probe['returnedHome'] and probe['cleanup']=={'inert':0,'bodyOverflow':'','keyboard':0,'dialogs':0}
assert not read('cleanup.json')['adbForwards']
assert subprocess.check_output(['git','-C','C:/rw/feedr12','status','--porcelain']).strip()==b''
write('observation-reconciliation.json',dict(status='PASS_WITH_EXPLICIT_FIXTURE_LIMITS',rawProbeStatusesPreserved=True,firstProbeStop='Share selector expected Share instead of actual Share post; all preceding Search/Inbox/avatar/edit checks completed; continuation used actual control',continuationFinalAssertion='HTTP-method allowlist omitted POST /api/share/canonical; exact deployed handler only validates/builds a URL and returns it, with no DB/social write. All preceding Share/keyboard/query/cleanup checks completed.',canonicalSource='8de78a8b100e91055ed02401c9864bdb53af21c2:backend-logic/shareArch/shareController.js:171',canonicalBuilder='backend-logic/shareArch/shareService.js:184',socialMutationRequests=0,repeatDeviceRunRequired=False))
out=dict(schema='rora-android-feed-batch3-r12-delivery/1',atUtc=datetime.datetime.now(datetime.timezone.utc).isoformat(),R=R,C=source['C'],S=source['S'],publication=source['publication'],trees=source['trees'],apiDeployment='4d2327da-13f7-48a8-9759-23fa5f62a704',installation='PASS',preflight='PASS',preservation='PASS',affectedChecks='PASS_WITH_RECORDED_LIMITS',accountId=30,draftReplyRows=10,pendingRowsAllNonDraftTypes=0,journalSha256=raw,sessionFingerprintUnchanged=True,signingUnchanged=True,firstInstallTimeUnchanged=True,apkSha256=build['artifact']['sha256'],entry=after['entry'],nativeBridge=ui['native'],sourceBindings=306,authorizedAvatarBytes=media['reads']['avatars'],installedAvatarRendering=ui['comments']['avatars'],cleanup='PASS',returned='Android Home',ownerNaturalAndroidRecheckReady=True,iphoneR12Receipt='Not yet published at consumed review branch874a4f6a; last verified R11',batchDeliveryComplete=False,remaining=['Initial native caret paint remains unverified; no fix claimed','No eligible Reader/Showcase work in current Feed; no fabricated native fixture','Two eligible recipients and no continuation;0/1/4/5+ and large-text behavior carry isolated proof','Current Aesthetic comments have no reply group; excerpt/collapse and new edit/edited metadata/send/retry/access-loss proof remain isolated','Search recipient input event automated inside installed app; opening/dismissal/editor/keyboard use native ADB taps and swipe','No live messages/comments/edits/deletes/shares or network fault injection','Per-parent reply pagination, Verse notifications/Overview, broader accessibility and store obligations remain outside this delivery'])
write('delivery-receipt.json',out)
print(json.dumps({'R':R,'installation':out['installation'],'preflight':out['preflight'],'preservation':out['preservation'],'affectedChecks':out['affectedChecks'],'accountId':30,'draftReplyRows':10,'pendingRows':0,'returned':out['returned']}))
