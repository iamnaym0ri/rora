import pathlib,json,hashlib,collections
E=pathlib.Path(__file__).resolve().parent
A=pathlib.Path('/Users/josh/Projects/rora-main-b4/.b6-builds/platform-sweep-client-parity-cfb9e32d')
def load(p):return json.loads((E/p).read_text())
def sha(p):return hashlib.sha256(p.read_bytes()).hexdigest()
pre=load('preinstall-preservation.json');after=load('installed-preservation.json');final=load('final-preservation.json')
for other in [after,final]:
 for k in ['account','journalHash','rows','push']:assert pre[k]==other[k],k
 assert other['durable']['matchesWorking'] and other['durable']['hash']==pre['journalHash']
assert final['path']=='/main/feed' and final['focus']=='BODY' and final['dialogs']==0
menu=load('optout-menu.json');root=load('optout-root.json');back=load('optout-overview-edge.json');indexback=load('optout-index-edge.json')
assert menu['probe'][0]['originalEnabled'] is True and menu['probe'][0]['injectedEnabled'] is False
assert any(b['label']=='Exit Verse' for b in menu['buttons'])
assert back['tier']==indexback['tier']=='member' and back['buttons']==indexback['buttons']
assert any(b['label']=='Back to Command Panel' for b in load('optout-overview.json')['buttons'])
assert not any(b['label']=='Back to Command Panel' for b in back['buttons'])
assert load('probe-restored.json')['probeGone'] is True
ordinary=load('ordinary-menu.json');assert ordinary['probe'] is None and ordinary['tier']=='member'
assert any(b['text']=='Settings' for b in ordinary['buttons'])
confirm=load('leave-confirmation.json');cancel=load('confirmation-cancelled.json')
assert any(b['text']=='Leave Quiet Machines' for b in confirm['buttons'])
assert any(b['text']=='Cancel' for b in confirm['buttons'])
assert not any(b['text']=='Leave Quiet Machines' for b in cancel['buttons'])
assert any(b.get('text','').startswith('Leave this VerseDeactivate') for b in cancel['buttons'])
assert load('ordinary-exit.json')['memberStillJoined'] and load('ordinary-exit.json')['subaccountId']==315
assert all(v['ok'] for v in load('installed-assets.json')['rows'])
events=[json.loads(s) for s in (E/'native-events.jsonl').read_text().splitlines()]
assert not any(v.get('target',{}).get('text')=='Leave Quiet Machines' for v in events)
logs={}
for p in (A/'source').glob('*.log'):logs[p.name]={'sha256':sha(p),'bytes':p.stat().st_size}
receipt={'execution':'imac-mvws6x3a-pbw8d','client':'cfb9e32d53dfa8cdcbbcb335b7afb422701b31ab','base':'53483b81cc657786cc558970771d4d385f39ead1','native':'2f5ea072a27f21cf2c1786af13b683bcd01112d2','serverFoldPass':'8736a8b3fb4503856fb1c97f65daf38ebf98f821 / #1575','verdict':'review-pass','finding':'PS-UX-IOS-720','proposedRegisterState':'fixed-unverified (development parity passed; final combined release pending)','installedOnce':True,'buildIdentity':'signed-build.json','sourceIdentity':'source-identity.json','compositionIdentity':'composition-identity.json','installedAssets':'installed-assets.json','tests':{'launcherRuntime':'22/22','ordinaryMobileBuild':'PASS; operations18/18; freeze9813/9813; bundle0forbidden','signing':'Xcode26.3/iOSSDK26.2; development; bothAppleentitlements; iPhone-only; codesignDeepStrict'},'physical':{'controlledOptout':'PASS: native Open Verse menu opens audience shell; Exit visible','nestedEdgeBack':'PASS: Overview to index','indexEdgeBack':'PASS: stays at index','ordinaryControl':'PASS: menu/Settings; Leave confirmation opened and Cancel native-tapped; Settings edge Back to index','exitSemantics':'Structural Exit is route navigation without confirmation. Membership Leave owns confirmation. Cancelled that dialog, never tapped Leave Quiet Machines. Structural route Exit used for Feed cleanup; member315 still joined.','probeRemoved':True,'nativeAccessibilityLabels':'Settings/Exit Verse/Close Command Panel exposed in WDA tree','keyboardVoiceOverTextSize':'unchanged #1548 facets carried; settings untouched; no fresh VoiceOver/large-text claim'},'preservation':{'account':28,'rowsExact':True,'journalExact':True,'pushExact':True,'rows':5,'journalHash':final['journalHash'],'finalAt':final['at'],'finalPath':final['path'],'focus':final['focus'],'dialogs':0,'automationStopped':True},'setupNotes':['Initial mobile build snapshot omitted legal-bound proof files; added exact committed blobs and ordinary build then passed; no guard/config weakening.','Ordinary reload retained open Command Panel; a request to find the root Open Verse menu safely stopped without input. Then Settings was checked, panel closed, and actual ordinary launcher rechecked successfully.'],'rawLogs':logs,'fixtureMarkersInArtifact':[],'productEdits':0,'liveSocialMutations':0,'productionActions':0,'mainUiTouched':'none','skills':['rora-iphone'],'limits':['Response-only recipe opt-out is controlled input, not a saved recipe change.','No production/provider/store acceptance; final combined-R gates and install remain.','PS-UX-IOS-720 accepted on this development candidate; final-release verification pending.']}
(E/'verification.json').write_text(json.dumps(receipt,indent=2)+'\n')
print(json.dumps({'verdict':receipt['verdict'],'finding':receipt['finding'],'preservation':receipt['preservation']},indent=2))
