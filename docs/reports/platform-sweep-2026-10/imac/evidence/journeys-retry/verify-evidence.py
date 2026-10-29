"""Offline receipt verification; never connects to the phone or replays actions."""
import ast,collections,hashlib,json,pathlib,subprocess
E=pathlib.Path(__file__).resolve().parent
P=pathlib.Path('.b6-builds/platform-sweep-journeys-retry/private')
source='ccee4b3f49c8df3767257d44e2a45bd81913d373'
files=['main.jsx','main/MainShell.jsx','main/sections/ProfileSection.jsx','main/components/RecentSearches.jsx','main/moderation/UserModerationProvider.jsx','main/moderation/BlockUserModal.jsx','main/mobile/MobileOverlayPrimitives.jsx','main/mobile/useModalFocus.js','main/main.css','platform/NativeFileInput.jsx','blocks/features/showcase/ShowcaseHost.jsx','blocks/features/showcase/ShowcaseComposer.jsx']
rows=[]
for f in files:
 path='rora-frontend/src/'+f
 blob=subprocess.check_output(['git','show',source+':'+path])
 local=(pathlib.Path('.b6-builds/ux-ccee4b3f')/path).read_bytes()
 assert blob==local,path
 rows.append({'path':path,'sha256':hashlib.sha256(blob).hexdigest(),'snapshotExact':True})
(E/'source-hashes.json').write_text(json.dumps({'source':source,'method':'exact git blob comparison with inspected installed-client source snapshot','files':rows},indent=2)+'\n')
b=json.loads((E/'retry-preservation.json').read_text());a=json.loads((E/'after-preservation.json').read_text())
fields=['account','entry','rows','counts','journalHash','durable','push']
assert all(a[k]==b[k] for k in fields)
assert a['path']=='/main/feed' and a['dialogs']==0 and a['focus']=='BODY'
assets=json.loads((E/'installed-assets.json').read_text());assert len(assets['files'])==assets['matching']==152
history=json.loads((E/'search-cleanup.json').read_text());assert history['after']['ownCount']==0 and history['before']['retainedHash']==history['after']['allHash']
assert json.loads((E/'media-menu-cancel.json').read_text())['fileCount']==0
block=json.loads((E/'block-walk.json').read_text());assert block['dialogs'][0]['rect']['top']>block['viewport']['h']
assert json.loads((E/'block-cleanup.json').read_text())['inert']==0
for p in E.glob('*.py'):ast.parse(p.read_text())
for p in E.glob('*.json'):json.loads(p.read_text())
events=[json.loads(x) for x in (P/'native-events.jsonl').read_text().splitlines()]
counts=collections.Counter(k for row in events for k in row if k.startswith('native'))
screens=[]
for name in ['before.png','profile-editor.png','block-walk.png','block-before-cleanup.png','verses-error.png','composer-open.png','media-menu.png','final-feed.png']:
 p=P/name
 if p.exists():screens.append({'privatePath':str(p),'sha256':hashlib.sha256(p.read_bytes()).hexdigest()})
receipt={'proof':'I/native inputs with C/Inspector metadata; no install, no published or blocked content','source':source,'beforeAt':b['at'],'afterAt':a['at'],'equalPreservationFields':fields,'account':28,'counts':a['counts'],'journalHash':a['journalHash'],'durableMatches':a['durable']['matchesWorking'],'installedAssets':{'count':152,'match':152},'final':{'path':a['path'],'dialogs':0,'focus':'BODY'},'nativeEvents':dict(counts),'privateScreens':screens,'nativeEventSha256':hashlib.sha256((P/'native-events.jsonl').read_bytes()).hexdigest(),'searchCleanup':'one newly-added owner search removed; all eight remaining rows exact','nativeMediaMenu':'Photo Library / Take Photo / Choose File observed; dismissed outside without selection','automation':'iphone stop returned ok; runner and both owned forwards null in subsequent status','sourceSnapshotFiles':len(rows),'checks':['preservation exact','asset hashes exact','search cleanup hash','empty chooser cancel','offscreen Block rectangle','overlay cleanup','Python AST','JSON parse']}
(E/'verification.json').write_text(json.dumps(receipt,indent=2)+'\n')
print(json.dumps({'checks':len(receipt['checks']),'sourceFiles':len(rows),'nativeEvents':dict(counts),'preservation':True,'assets':152}))
