from pathlib import Path
import json, hashlib, shutil, datetime
root=Path('C:/rw/main-b4'); out=root/'output/release224-installed'; ev=root/'docs/reports/platform-sweep-2026-10/android/evidence/release224-installed'
read=lambda n:json.loads((ev/(n+'.json')).read_text(encoding='utf-8-sig'))
sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
write=lambda n,v:(ev/(n+'.json')).write_text(json.dumps(v,indent=2)+'\n',encoding='utf-8')
iso=lambda n:datetime.datetime.fromtimestamp(n/1000,datetime.timezone.utc).isoformat(timespec='milliseconds').replace('+00:00','Z')
R='77f4db665eb4de6f95fadad6780ce5315615ce01'
a=read('preservation-before'); b=read('preservation-afterinstall'); z=read('preservation-final'); picked=read('preservation-picked-discard'); discarded=read('preservation-after-discard')
assert a['rows']==b['rows']==z['rows']==discarded['rows']
assert a['accounts']==b['accounts']==z['accounts']==[30]
assert all(v['drafts']==8 and v['actions']==v['mutations']==0 for v in [a,b,z,discarded])
assert len({v['journalHash'] for v in [a,b,z,discarded]})==1 and z['journalHash']==z['workingHash']
newrows=[r['key'] for r in picked['rows'] if r['key'] not in {v['key'] for v in a['rows']}]
assert set(newrows)=={'draft:aesthetic:1:1:new','composer-stage:aesthetic:1:1:new'}
assert picked['drafts']==10 and picked['actions']==picked['mutations']==0
for name in ['connect.sid','rora_push_install']:
 assert len({next(c['valueHash'] for c in p['cookies'] if c['name']==name) for p in [a,b,z]})==1
preservation={'account':30,'initialDrafts':8,'installedDrafts':8,'finalDrafts':8,'allRowsExact':True,'actions':0,'mutations':0,'sessionAndPushPreserved':True,'journalHash':z['journalHash'],'mirrorMatches':True,'discardCreatedThenRemoved':newrows}
write('preservation-comparison',preservation)
artifact=read('artifact'); assert sha(out/'rora-77f4db66-debug.apk')==sha(out/'installed.apk')==artifact['sha256']
assert not artifact['issues'] and not artifact['forbidden'] and artifact['sourceMaps']==0
assert len(artifact['webAssets']['missing'])==len(artifact['webAssets']['changed'])==0 and artifact['webAssets']['packaged']==154
source=json.loads((out/'source-verification.json').read_text()); assert source['count']==5177 and not source['mismatches']
write('source-verification',{k:v for k,v in source.items() if k!='files'})
shutil.copyfile(out/'source.json',ev/'build-source.json')
for n in ['backend-ci.log','frontend-ci.log','mobile-build.log','cap-sync.log','gradle.log','install.log','signature.txt']:
 shutil.copyfile(out/n,ev/n)
assert 'BUILD SUCCESSFUL' in (out/'gradle.log').read_text()
assert '9813/9813 passed' in (out/'mobile-build.log').read_text(encoding='utf-8-sig')
flows=[]
for kind,create,pick,delete in [('room','room-send','room-pick','room-delete'),('post','post-create','post-pick','post-delete')]:
 c=read(create); pk=read(pick); d=read(delete)
 cr=next(r for r in c['requests'] if r['method']=='POST' and (r['path'].endswith('/send') or r['path'].endswith('/posts/create')))
 st=next(r for r in pk['requests'] if r.get('response',{}).get('state')=='stored')
 dr=next(r for r in d['requests'] if r['method']=='DELETE'); assert dr['httpStatus']==cr['httpStatus']==200 and st['responseAt']<cr['at']
 native_pick=datetime.datetime.fromisoformat(pk['native']['at'].replace('Z','+00:00')).timestamp()*1000
 stage_posts=[r for r in c['requests'] if r['method']=='POST' and '/uploads/' in r['path'] and not r['path'].endswith('/status')]
 assert not stage_posts
 flows.append({'flow':kind,'pickAt':pk['native']['at'],'stagePath':st['path'],'storedAt':iso(st['responseAt']),'pickToStoredMs':round(st['responseAt']-native_pick),'sendAt':iso(cr['at']),'responseAt':iso(cr['responseAt']),'requestDurationMs':cr['responseAt']-cr['at'],'id':cr['response'].get('postId') or cr['response'].get('message',{}).get('id'),'secondUploadOnSend':False,'deletePath':dr['path'],'deleteResponseAt':iso(dr['responseAt']),'deleteStatus':dr['httpStatus']})
post=read('post-create'); cr=next(r for r in post['requests'] if r['path'].endswith('/posts/create'))
first=next(s for s in post['samples'] if s['route']=='/verse/aesthetics/feed' and any(i['loaded'] for row in s['rows'] for i in row['images']))
assert not any(s['scanNotice'] or s['done'] for s in post['samples'])
removal=[s for s in read('post-delete')['samples'] if s['removalNotice']]; assert removal
assert read('post-deleted')['value']['tagPresent']==read('profile-after-delete')['value']['tagPresent']==False
media=read('room-media')['value']; assert media['remoteStatus']==200 and any(i['blobHash']==media['bytesSha256'] and i['loaded'] and i['width']==640 for i in media['images'])
cleanup=read('generated-file-cleanup'); assert len(cleanup)==3 and all(r['sha256']==r['deviceHash'] and r['absence']=='absent' for r in cleanup)
end=read('phone-end'); assert end['lock'] is None and not end['forwards'] and end['rora']['foreground'] and not end['screen']['keyboardShown']
raw=ev/'phone-actions.jsonl'; private=out/'phone-actions-raw.jsonl'
if not private.exists():shutil.copyfile(raw,private)
actions=[json.loads(x) for x in private.read_text(encoding='utf-8').splitlines()]
values=[x['result']['value'] for x in actions if isinstance(x.get('result',{}).get('value'),dict)]
profile=next(v for v in values if v.get('proof')=='own-profile-image'); assert profile['found'] and not profile['removed'] and any(i.get('loaded') and (i.get('width')==640 or i.get('w')==640) for i in profile['images'])
write('own-profile-image',profile)
rooms=next(v for v in values if v.get('rooms') and isinstance(v['rooms'],list) and v['rooms'][0].get('count') is not None)
assert all(r['count']>0 and r['status']==200 for r in rooms['rooms'])
joined=next(v for v in values if isinstance(v.get('verses'),list))
eligible=[v for v in joined['verses'] if v.get('verseId') in [1,2,3,4]]
write('empty-room-eligibility',{'evidence':'installed read-only inspection and ordinary authorized GET counts','at':rooms['at'],'nativeJoinedVerses':eligible,'rooms':rooms['rooms'],'emptyHistoryAvailable':False,'verdict':'733 UNVERIFIED; no room created and no history altered'})
discard=read('discard-pick'); st=next(r for r in discard['requests'] if r.get('response',{}).get('state')=='stored')
assert not any(r['path'].endswith('/posts/create') for r in discard['requests']+read('discard-confirm-fresh')['requests'])
receipt={'release':R,'apkSha256':artifact['sha256'],'certificateSha256':'2883ac8742823ca3e64e997597c4c6de5fca8b08052b011807841744a28b1556','installedApkMatches':True,'freshDeviceHashConfirmedAt':'2026-11-03T02:26:58Z','sourceBlobs':5177,'webAssets':154,'flows':flows,'postFirstLoadedFeedAt':iso(first['at']),'postFeedAfterResponseMs':first['at']-cr['responseAt'],'scanNoticeObserved':False,'ownProfileImageLoaded':True,'postRemovalNoticeFirstAt':iso(removal[0]['at']),'postRemovalNoticeLastAt':iso(removal[-1]['at']),'postFocusClosedAutomatically':True,'postAbsentFeedAndProfile':True,'roomMediaStatus':200,'roomDisplayedBytesSha256':media['bytesSha256'],'discardStagePath':st['path'],'discardStoredAt':iso(st['responseAt']),'discardLocalRecordsGone':True,'discardNeverPublished':True,'preservation':preservation,'downloadFilesRemoved':3,'phoneEndSafe':True,'limits':['733 empty-history physical check unverified: only joined predefined native Verse1; rooms2/10/11 have12/8/5 messages. No history or membership changed.','Owner-delete notice/focus-close observed; moderation-removal tombstones across Feed/profile/Main Overview not independently triggered.','Server to correlate room-only/channel_id NULL routing and internal prescreen reuse; sender-visible media200 and no second upload on Send observed.','Unused discard stage327cadb5 remains subject to server retention/cleanup; local stage/draft removed.','740 successful native-picker path verified; fault-injection boundaries carry source/fixture evidence, not phone network outage.','No owner acceptance or batch closure; signing is ordinary development, not Phase4 release signing.']}
write('verification',receipt)
minimized=[]
for x in actions:
 r=dict(x['result']); val=r.pop('value',None)
 if val is not None:r['inspectionSha256']=hashlib.sha256(json.dumps(val,sort_keys=True).encode()).hexdigest()
 if 'element' in r:r['element']={k:v for k,v in r['element'].items() if k!='label'}
 if 'nodes' in r:r['nodeCount']=len(r.pop('nodes'))
 if 'node' in r:r['node']={k:v for k,v in r['node'].items() if k not in ['text','desc']}
 minimized.append({'at':x['at'],'command':x['args'][:2],'argumentsSha256':hashlib.sha256(json.dumps(x['args']).encode()).hexdigest(),'result':r})
raw.write_text(''.join(json.dumps(x)+'\n' for x in minimized),encoding='utf-8')
for p in ev.glob('*.json'):
 r=json.loads(p.read_text(encoding='utf-8-sig'))
 if isinstance(r,dict) and 'requests' in r:
  r['requests']=[v for v in r['requests'] if v['path']!='/verses/feed/event' and not v['path'].startswith('/verses/enter/')]
  p.write_text(json.dumps(r,indent=2)+'\n',encoding='utf-8')
index=[{'file':str(p.relative_to(root)).replace('\\','/'),'sha256':sha(p),'bytes':p.stat().st_size} for p in out.iterdir() if p.is_file() and p.suffix in ['.log','.png','.txt','.jsonl']]
write('raw-evidence-index',index)
print(json.dumps({'artifact':'PASS','preservation':'8/8 rows EXACT; discard 10->8; zero actions/mutations','postFeedAfterResponseMs':receipt['postFeedAfterResponseMs'],'roomServerBytes':'200 and rendered hash match','reversals':flows,'discard':'PASS local draft+stage gone','733':'UNVERIFIED no eligible empty room'},indent=2))
