"""Offline verification. Published mode checks summaries, not private pixels/HTTP.

Source comparisons use pinned Git objects, never another role's current checkout.
Local mode additionally rehashes every raw result and native PNG.
"""
from pathlib import Path
from urllib.parse import urlparse
import hashlib
import json
import subprocess
import sys

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[4]
BASE = 'e8facf171824596d1afdacbaf8f5ede6fd89b545'
R12 = '8de78a8b100e91055ed02401c9864bdb53af21c2'
INPUT = 'c1f9a6739b7436079e99464bb8ba0a0a420e2b5d'
PINS = {
 'docs/reports/main-batch4/ios/unit-6-native-media.md': '192ca9b0acdd8587d2d451f33e2640a0da5060e95931791e19b78ff5d52169cc',
 'docs/reports/main-batch4/ios/unit-6-native-media/evidence.json': '074749cdb6d8eb384ece389e02d1ad09bb44c7bae76828bd7b7a48a271c682aa',
 'docs/reports/main-batch4/ios/unit-6-native-media/verification.json': '224365ef8467f31c13476b949037e73e1a5163350273f58b982a51a74b6529fc',
 'docs/reports/main-batch4/index.md': '1833733bbc07cc9e026ecea07ab466af5471bd276934291606b32ae7722383b1',
}
SOURCES = [
 'rora-frontend/src/pages/VersePreviewPage.jsx',
 'rora-frontend/src/main/sections/VersesSection.jsx',
 'rora-frontend/src/main/feed/MainCommentsSheet.jsx',
 'rora-frontend/src/blocks/features/reader/ReaderView.jsx',
 'rora-frontend/src/main/messages/components/LookIntoNativeConversation.jsx',
 'rora-frontend/src/main/messages/lib/lookIntoCommunication.js',
 'rora-frontend/src/components/media/ProtectedImage.jsx',
 'rora-frontend/src/platform/useProtectedMedia.js',
 'backend-logic/verseArch/recipes/readerRuntimeService.js',
 'backend-logic/verseArch/verseModel.js',
 'backend-logic/verseArch/verseService.js',
]
SURFACES = ['library-preview-controls','library-author-state','reader2920-images',
            'feed2920-comments-state','feed3452-comments-state']
POSITIONS = ['feed-controls','feed-reader-position-1','feed-reader-position-2',
             'feed-reader-position-3','feed-reader-position-4','feed-control-position']

def sha(b): return hashlib.sha256(b).hexdigest()
def blob(c,p): return subprocess.check_output(['git','show',c+':'+p],cwd=ROOT)
def load(n): return json.loads((HERE/(n+'-result.json')).read_text())
def rawhash(n): return sha((HERE/(n+'-result.json')).read_bytes())
def source(s):
 if not s: return None
 u=urlparse(s)
 return {'scheme':u.scheme,'host':u.netloc,'sha256':sha(s.encode())}
def image(n):
 return {**{k:v for k,v in n.items() if k not in ['src','currentSrc']},'source':source(n.get('src'))}
def target(t):
 return {k:t[k] for k in ['verseId','instanceKey','recipeKey','surfaceKind','workId','capabilities'] if k in t}
def surface(n):
 d=load(n)
 out={k:d[k] for k in ['at','path','entry','scrollY','visualHeight','offsetTop','resource','packet','inertCount','activeEditable'] if k in d}
 out['images']=[image(i) for i in d['images']]
 # Exclude displayed usernames, work descriptions and private conversation buttons.
 if d.get('author'): out['authorBox']={k:d['author'][k] for k in ['rect','images','fallback'] if k in d['author']}
 out['raw_sha256']=rawhash(n)
 return out
def preservation(n):
 d=load(n);j=d['working']['journal']
 return {**{k:d[k] for k in ['at','path','account','meStatus','entries','hashes']},
  **{k:j[k] for k in ['byType','actions','mutations','unknownTypes']},
  'rowValueHashes':d['working']['rowValueHashes'],'durableMatchesWorking':d['durable']['matchesWorking'],'raw_sha256':rawhash(n)}

def checks(e):
 a=e['actions']; receipts={x['name']:x for x in a}
 assert len(a)==len(receipts)==68 and all(x['exit']==0 for x in a)
 assert sum(x['operation']=='inspect' for x in a)==24
 assert len(e['captures'])==16 and all(not x['published'] for x in e['captures'])
 for n,s in e['surfaces'].items(): assert s['raw_sha256']==receipts[n]['result_sha256']
 for n,s in e['feedPositions'].items(): assert s['raw_sha256']==receipts[n]['result_sha256']
 for n,k in [('library-preview-read','previewRead'),('reader2920-read','readerRead'),('reader2920-state','nativeDiscussion'),('settled-cleanup','cleanup')]:
  assert e[k]['raw_sha256']==receipts[n]['result_sha256']
 for phase,n in [('before','before-preservation'),('after','after-preservation')]:
  p=e['preservation'][phase]
  assert p['raw_sha256']==receipts[n]['result_sha256']
  assert p['account']==28 and p['meStatus']==200 and p['byType']=={'draft':24}
  assert p['actions']==p['mutations']==0 and not p['unknownTypes'] and p['durableMatchesWorking']
  assert p['rowValueHashes']==e['preservation']['before']['rowValueHashes']
  assert p['hashes']==e['preservation']['before']['hashes']
  assert p['entries']==['capacitor://app.rorasocial.com/assets/index-CJbl8o7d.js']
 p=e['previewRead'];assert p['status']==200 and p['verse']=={'id':303,'slug':'my-liblary'} and p['creatorUserId']==28
 assert p['viewer']=={'authenticated':True,'isOwner':True,'isMember':True,'cta':'enter'}
 r=e['readerRead'];assert r['status']==200 and r['path']=='/verses/219/reader/works/2920/discussion?limit=20'
 assert r['nextCursor'] is None and r['threads'][0]['id']=='151' and r['threads'][0]['subaccountId']=='315'
 d=e['nativeDiscussion'];assert d['target']['verseId']==219 and d['target']['workId']=='2920' and d['target']['recipeKey']=='reader'
 assert d['target']['capabilities']['canMarkRead'] is False and d['messageCount']==1 and d['selfSubaccountId']==315
 assert d['authors'][0]['senderSubaccountId']==315 and d['authors'][0]['id']=='151'
 expected='d6ad7ae69b030e60c6aff23ea5f586850b26e53e16e8a7f5110acdaf6545408e'
 for s in [p['avatar'],r['threads'][0]['avatar'],d['authors'][0]['avatar']]: assert s['sha256']==expected
 for n,size in [('library-author-state',76),('reader2920-images',44),('feed2920-comments-state',40)]:
  images=e['surfaces'][n]['images'];assert len(images)==1
  i=images[0];assert i['decoded'] is False and i['naturalWidth']==i['naturalHeight']==0 and i['complete'] is True
  assert i['rect']['width']==i['rect']['height']==size and i['source']['sha256']==expected
 f=e['surfaces']['feed2920-comments-state']
 assert f['resource']['key']=='219:reader:2920' and f['packet']['contentId']==2920
 assert f['packet']['verse']['verseId']==219 and f['images'][0]['mediaState']=='ready'
 c=e['surfaces']['feed3452-comments-state'];assert c['resource']['key']=='303:reader:3452'
 assert len(c['images'])==6 and all(i['decoded'] and i['naturalWidth']==i['naturalHeight']==736 and i['source']['scheme']=='blob' for i in c['images'])
 assert sum(i['rect']['width']==0 for i in c['images'])==2 # mounted collapsed replies, not six visibly displayed rows
 pos=e['feedPositions']['feed-controls']['comments']
 assert len([x for x in pos if x.get('verseId')==219])==4
 assert len([x for x in pos if x.get('verseId')==228])==3
 for i in [315]:
  peer=json.loads(blob('2fb0be782b152b83553d5304c053738dc10a3dad','docs/reports/main-batch4/server/evidence/reader-avatar-media.json'))
  assert next(x for x in peer['avatars'] if x['personaId']==str(i))['sourceHash']==expected
 peer=json.loads(blob('99b30458b3574cf52412f2976a231bba22259b4c','docs/reports/main-batch4/server/evidence/preview-avatar-media.json'))
 assert next(x for x in peer['creators'] if x['userId']==28)['sourceHash']==expected
 c=e['cleanup'];assert c['path']=='/main/feed' and not c['activeEditable'] and not c['dialogs']
 assert c['scrollY']==c['offsetTop']==c['inertCount']==0 and c['visualHeight']==896 and not c['settledDiagnostics']
 assert e['lockRelease']=={'ok':True,'holder':None}
 for p,h in PINS.items(): assert sha(blob(INPUT,p))==h
 for p,h in e['runtimeSourceHashes'].items(): assert sha(blob(R12,p))==h
 for p,h in e['runtimeTrees'].items():
  for commit in [R12,BASE]:assert subprocess.check_output(['git','rev-parse',commit+':'+p],cwd=ROOT,text=True).strip()==h
 assert sha((HERE/'reader-contract.txt').read_bytes())==e['readerContractHash']
 assert '16/16 passed' in (HERE/'reader-contract.txt').read_text()

if '--published' in sys.argv:
 e=json.loads((HERE/'evidence.json').read_text())
 assert e['actions']==[json.loads(l) for l in (HERE/'actions.jsonl').read_text().splitlines()]
 checks(e)
 print(json.dumps({'pass':True,'mode':'published summary consistency; private pixels and raw HTTP not independently reproduced','commands':68,'jsInspections':24,'privateCaptureHashes':16,'draftValues':24,'inputArtifacts':4}))
 sys.exit(0)

a=[json.loads(l) for l in (HERE/'actions.jsonl').read_text().splitlines()]
assert all(sha((HERE/x['result']).read_bytes())==x['result_sha256'] for x in a)
p=load('library-preview-read');r=load('reader2920-read');d=load('reader2920-state')
e={'schema':1,'task':'imac-continue-after-source','execution':'imac-mvatuoq9-37l4h','inputSource':INPUT,'sourceBase':BASE,'installedR':R12,
 'device':{'model':'iPhone 11','os':'iOS 27.0 (24A437)','udid':'00008030-000C4D5C346B402E','transport':'USB','nativeInput':'WebDriverAgent 16.15.0 XCTest','points':[414,896],'pixels':[828,1792],'binding':'Carried from prior capability receipt; native helper commands reused existing runner, no build/install.'},
 'labels':{'actions':'Native input except inspect. No JS activation/input.','inspections':'Read-only JS metadata/decode; not native input.','captures':'Unmodified private PNGs; hashes alone do not reproduce pixels.','reads':'Bounded credentialed GETs with the existing phone session; no session creation.'},
 'actions':a,'surfaces':{n:surface(n) for n in SURFACES},
 'feedPositions':{n:{'at':load(n)['at'],'path':load(n)['path'],'scrollY':load(n)['scrollY'],'comments':[x for x in load(n)['comments'] if x.get('verseId') in [219,228,303]],'raw_sha256':rawhash(n)} for n in POSITIONS},
 'previewRead':{'at':p['at'],'path':p['path'],'status':p['status'],'verse':p['verse'],'creatorUserId':p['author']['userId'],'avatar':source(p['author']['avatarUrl']),'viewer':p['viewer'],'raw_sha256':rawhash('library-preview-read')},
 'readerRead':{'at':r['at'],'path':r['path'],'status':r['status'],'capabilities':r['capabilities'],'nextCursor':r['nextCursor'],'threads':[{'id':t['id'],'subaccountId':t['author']['subaccountId'],'avatar':source(t['author']['avatar']['src']),'replyCount':len(t['replies'])} for t in r['threads']],'raw_sha256':rawhash('reader2920-read')},
 'nativeDiscussion':{'at':d['at'],'path':d['path'],'target':target(d['target']),'selfSubaccountId':d['selfSubaccountId'],'messageCount':d['messageCount'],'authors':[{'id':m['id'],'senderSubaccountId':m['senderSubaccountId'],'avatar':source(m['senderPfp'])} for m in d['authors']],'raw_sha256':rawhash('reader2920-state')},
 'preservation':{'before':preservation('before-preservation'),'after':preservation('after-preservation')},
 'cleanup':{**load('settled-cleanup'),'raw_sha256':rawhash('settled-cleanup')},'lockRelease':json.loads((HERE/'lock-release.json').read_text()),
 'captures':[{'name':x['name'],'localFile':'private/'+x['name']+'.png','sha256':sha((HERE/'private'/(x['name']+'.png')).read_bytes()),'published':False} for x in a if x['operation']=='screenshot'],
 'inputArtifactHashes':PINS,'runtimeSourceHashes':{p:sha(blob(R12,p)) for p in SOURCES},
 'runtimeTrees':{p:subprocess.check_output(['git','rev-parse',R12+':'+p],cwd=ROOT,text=True).strip() for p in ['rora-frontend','rora-frontend/ios','backend-logic']},
 'readerContractHash':sha((HERE/'reader-contract.txt').read_bytes()),
 'retainedLimitations':[
  'R12 baseline reproduction only. No runtime change, new build/install, deployed candidate, or owner acceptance.',
  'Persona315 belongs to account28 in another Reader Verse. Other peoples personas, friend31 authenticated bytes and absence/denial/error fixtures are not covered.',
  'Server byte checks are attributed prior evidence; this turn did not obtain corrected gateway bytes for the failed source.',
  'Six control avatar nodes include two collapsed replies and offscreen roots. Native screenshot proves only visible rows.',
  'Initial owned screenshot caught loading; later inspection/captures show loaded cards. Names are action intent, not proof a requested viewport change occurred.',
  'A local request for missing unit-1-native/geometry.js failed before Web Inspector invocation and exited the first lock. The second hold reacquired successfully. No device command/result exists for that failed inspection.',
  'One center Feed swipe did not move the list and a Cannot reach Rora notice was visible; source of that read notice was not instrumented. A margin swipe reached the target. No social control was submitted.',
  'The comments probe rows selector matched no rd-comment class; rows=0 is not a comment count. Canonical props, native screenshots and image nodes are the evidence used.',
  'No full network-write audit. Journal zero describes local pending operations. No Enter Verse, view-tracking endpoint, send/post/save/like/report/share or text entry was intentionally activated.',
  'Private screenshots and raw UI/HTTP remain local. Published checks establish summary consistency/provenance, not independent pixel reproduction.'
 ]}
checks(e)
(HERE/'evidence.json').write_text(json.dumps(e,indent=2)+'\n')
print(json.dumps({'pass':True,'mode':'local raw receipts and private capture hashes','commands':68,'jsInspections':24,'privateCaptureHashes':16,'draftValuesPreserved':24,'inputArtifacts':4,'runtimeUnchanged':True}))
