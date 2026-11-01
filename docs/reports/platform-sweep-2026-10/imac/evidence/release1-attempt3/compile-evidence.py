"""Compile sanitized receipts; no phone mutation, credentials or provider calls."""
from pathlib import Path
import subprocess,json,datetime,hashlib,collections
E=Path(__file__).resolve().parent
R='662e3cf2f48468b657189c424bf9c95a12ab5f41'
now=lambda:datetime.datetime.now(datetime.timezone.utc).isoformat()
put=lambda n,v:(E/n).write_text(json.dumps(v,indent=2)+'\n')
load=lambda n:json.loads((E/n).read_text())
def command_json(args):
    p=subprocess.run(args,capture_output=True,text=True)
    return json.loads(p.stdout)
I='/Users/josh/.local/share/rora-ios-device/bin/iphone'
st=command_json([I,'status']);lk=command_json([I,'lock-status'])
put('automation-stopped.json',{'at':now(),'wdaStopped':st['wda'] is None,'runnerStopped':st['runner_pid'] is None,'forwardsStopped':all(v is None for v in st['forwards'].values()),'lockFree':lk['holder'] is None})
src=json.loads((E.parent/'release1/source-identity.json').read_text())
for item in src['inputs']:
    assert hashlib.sha256(subprocess.check_output(['git','show',item['commit']+':'+item['path']])).hexdigest()==item['sha256']
for path in ['rora-frontend','rora-frontend/src','rora-frontend/ios']:
    assert subprocess.check_output(['git','rev-parse',R+':'+path])==subprocess.check_output(['git','rev-parse','ccee4b3f:'+path])
guards={p:json.loads(Path(p).read_text())['git']['deploymentEnabled'] for p in src['guards']}
assert all(v is False for v in guards.values())
assert json.loads(Path('shared/legal/release.json').read_text())['activationAllowed'] is False
put('source-current.json',{'at':now(),'release':R,'remoteIOSAtStart':'8b3397e215b60db7a3e0ae6fb45dc4724f827c02','remoteReleaseBranchAtStart':'ddc9724cb5baaa9cf0cbed7c03066e4f4fc76b8c','remoteProdPinAtStart':R,'inputHashes':src['inputs'],'installedSource':'ccee4b3f49c8df3767257d44e2a45bd81913d373','frontendTree':'d41216028d5c9331694ea911e73a62e1c191ccd7','exactFrontendAndNativeEquality':True,'guards':guards,'activationAllowed':False})
private=Path('.b6-builds/platform-sweep-release1-attempt3/private')
events=[json.loads(line) for line in (private/'native-events.jsonl').read_text().splitlines()]
put('native-input-receipt.json',{'method':'P2 native WebDriverAgent touch and keyboard; I Inspector only for file/route setup and inspection','rawPrivatePath':str((private/'native-events.jsonl').resolve()),'sha256':hashlib.sha256((private/'native-events.jsonl').read_bytes()).hexdigest(),'eventCounts':dict(collections.Counter(k for e in events for k in e if k!='at')),'screens':[{'at':e['at'],'path':e['privateFreshScreen'],'sha256':e['sha256']} for e in events if 'privateFreshScreen' in e]})
a=load('before-preservation.json');b=load('after-preservation.json');post=load('post3488-publication.json')
rows=[json.loads(line) for line in (E/'network.jsonl').read_text().splitlines()]
mut=[x for x in rows if x.get('method') in ['POST','DELETE'] and x.get('path','').startswith('/verses/aesthetic/posts')]
artifact=Path('.b6-builds/ux-ccee4b3f-artifacts/ordinary.zip')
ziphash=hashlib.sha256(artifact.read_bytes()).hexdigest()
receipt={
 'release':R,'execution':'imac-mvu1jig4-hdels','attempt':3,
 'outcome':'ios-installed: existing identical ordinary build retained; benign upload and removal verified','at':now(),
 'installed':{'app':'com.rorasocial.app','version':'1.0.0','build':'1','source':'ccee4b3f49c8df3767257d44e2a45bd81913d373','zipSha256':ziphash,'assets':152,'matching':152,'buildsThisAttempt':0,'installsThisAttempt':0},
 'upload':{'account':28,'persona':1,'verseId':1,'caption':'[sweep-test] iPhone Release 1 retry3 20261029','visibility':'private','postId':3488,'uploadId':None,
  'uploadIdLimit':'Create endpoint returned postId; no separate uploadId exposed. Do not substitute post, media-entry or object ID for it.',
  'mediaEntryId':post['media'][0]['id'],'mediaObjectId':post['gate']['checks']['media']['objects'][0]['objectId'],
  'fixture':load('fixture.json'),'attempts':1,'resends':0,'nativePublishAndRemovalRequests':mut,
  'publication':{'moderationState':post['moderation']['moderationState'],'admission':post['moderation']['admission'],'imageRendered':post['imageRendered']}},
 'healthBefore':load('health-before.json'),'healthAfter':load('health-after.json'),'healthFinal':load('health-final.json'),
 'cleanup':load('remove-readback.json'),
 'preservation':{'beforeAt':a['at'],'afterAt':b['at'],'equalFields':[k for k in ['account','journalHash','rows','durable','entry','origin','counts'] if a[k]==b[k]],'journalHash':b['journalHash'],'counts':b['counts'],'durableMatches':b['durable']['matchesWorking'],
  'pushRecordHashEqual':a['push']==b['push'],'pushRecordChanges':[k for k in set(a['push'])|set(b['push']) if a['push'].get(k)!=b['push'].get(k)],
  'pushLimit':'Installation hint (v,id) changed across ordinary app reload/registration. Source pushReconciler reset clears this hint and saveHint stores the server registration ID. POST200 observed; whole push-record identity is not claimed. No push/account/network setting manually edited; notification-owner hash unchanged.',
  'finalPath':b['path'],'finalFocus':b['focus'],'dialogs':b['dialogs']},
 'automation':load('automation-stopped.json'),
 'limits':['File selection used Inspector through ordinary NativeFileInput boundary, not native picker proof.',
  'Native profile opened and rendered test image. Cleanup focus entry used same-origin Inspector route setup; removal controls were native.',
  'Matching/block/error/recovery proofs carry as source/mock/disposable evidence; no live block-path test.',
  'Server owns release reconciliation and database/storage confirmation; no global release/owner-acceptance claim.',
  'After DELETE200 the focus still rendered its cached item until native Close; server absence independently checked before closing.']}
put('receipt.json',receipt)
assert len([x for x in mut if x['method']=='POST' and x.get('phase')=='sent'])==1
assert len([x for x in mut if x['method']=='DELETE' and x.get('phase')=='sent'])==1
assert [x['status'] for x in mut if 'status' in x]==[200,200]
assert receipt['cleanup']['detailStatus']==404 and receipt['cleanup']['ownPostsStatus']==200 and not receipt['cleanup']['tagged']
assert receipt['upload']['publication']['admission']['state']=='released' and receipt['upload']['publication']['imageRendered']
assert len(receipt['preservation']['equalFields'])==7 and b['path']=='/main/feed' and b['focus']=='BODY' and b['dialogs']==0
assert all(receipt['automation'][k] for k in ['wdaStopped','runnerStopped','forwardsStopped','lockFree'])
assets=load('installed-assets.json');assert assets['count']==assets['matching']==152
for name in ['healthBefore','healthAfter','healthFinal']:
    h=receipt[name];assert h['deployedSha']==R and h['knownContent']['state']=='ready'
    assert h['knownContent']['window']['successRate']==1 and h['knownContent']['window']['scans']>=1
    assert sum(h['knownContent']['holds'].values())==0 and h['knownContent']['lastErrorReason'] is None
print(json.dumps({'result':'PASS: one upload, released/rendered, one removal/404, preserved originals, identical installed assets, healthy L1, automation stopped','receiptSha256':hashlib.sha256((E/'receipt.json').read_bytes()).hexdigest(),'zipSha256':ziphash,'preservation':receipt['preservation']},indent=2))
