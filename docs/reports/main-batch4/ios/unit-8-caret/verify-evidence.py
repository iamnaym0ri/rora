"""Offline evidence audit, not a UI test or proof of a fix.

Local mode rehashes raw receipts/frames and uses Pillow for color measurements.
--published verifies portable summaries and four unmodified public captures.
--published --pixels additionally recomputes their measurements with Pillow.
Source comparisons use pinned Git objects, never the current client branch.
"""
from pathlib import Path
import hashlib
import json
import subprocess
import sys

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[4]
INPUT = 'b52f373197f1717c21525c644f62a67ce4f393b8'
R12 = '8de78a8b100e91055ed02401c9864bdb53af21c2'
PINS = {
 'docs/reports/main-batch4/ios/unit-7-avatars.md':'b5e59e3f532b5730dbfa6ff28b412e37bcccc4602db9e289e6d4c72a134748f6',
 'docs/reports/main-batch4/ios/unit-7-avatars/evidence.json':'e2be7b71f4ddadcfdd4ca725b665e70e241208d30c56f2b55e71b0331744557a',
 'docs/reports/main-batch4/ios/unit-7-avatars/verification.json':'4d742b33d1e8b7ddd9c945b5ca80f900e68cb91b84a5c654df2c35bfd795bf98',
 'docs/reports/main-batch4/index.md':'952b70d11be078e393f833f2e0fe94d1f817bf24abe3e5421e06a09eda40be99',
}
SOURCES = ['rora-frontend/src/main/feed/MainCommentsSheet.jsx',
 'rora-frontend/src/main/feed/feedBatch.css','rora-frontend/src/main/mobile/useKeyboardInset.js',
 'rora-frontend/src/main/mobile/MobileOverlayPrimitives.jsx']
PROBES = ['drive.py','caret-state.js','layout-styles.js','../unit-1-native/preservation.js',
 '../unit-1-native/ui-snapshot.js','../unit-5-attachments/settled-cleanup.js']
STATES = ['half-before-focus','half-focused-empty','half-typed','half-empty-restored',
 'half-after-done','full-before-focus','full-confirmed-before-focus','full-focused-empty',
 'after-full-close','reopen-half-before','reopen-confirmed-half','reopened-half-focused','reopened-keyboard-closed']
STREAMS = ['half-first-focus','full-first-focus','reopened-half-focus']
PUBLIC = [
 ('private/half-first-focus/frame-0055-1792148367.611.jpg','captures/half-empty-misplaced.jpg',[48,700,62,1020]),
 ('private/full-focused-native.png','captures/full-empty-inside.png',[48,700,62,1020]),
 ('private/half-typed-native.png','captures/half-typed-inside.png',[76,700,94,1020]),
 ('private/reopened-half-native.png','captures/reopened-half-misplaced.png',[48,700,62,1020]),
]

def sha(b): return hashlib.sha256(b).hexdigest()
def blob(c,p): return subprocess.check_output(['git','show',c+':'+p],cwd=ROOT)
def load(n): return json.loads((HERE/(n+'-result.json')).read_text())
def rawhash(n): return sha((HERE/(n+'-result.json')).read_bytes())
def sample(p,roi):
 from PIL import Image
 with Image.open(p) as im:
  assert im.size==(828,1792)
  rgb=im.convert('RGB'); points=[]
  for y in range(roi[1],roi[3]):
   for x in range(roi[0],roi[2]):
    r,g,b=rgb.getpixel((x,y))
    if b>130 and b>r*1.4 and b>g*1.2: points.append((x,y))
 return {'count':len(points),'bounds':[min(x for x,y in points),min(y for x,y in points),max(x for x,y in points),max(y for x,y in points)] if points else None}
def preservation(n):
 d=load(n);j=d['working']['journal']
 return {**{k:d[k] for k in ['at','path','account','meStatus','entries','hashes']},
  **{k:j[k] for k in ['byType','actions','mutations','unknownTypes']},
  'rows':j['rows'],'rowValueHashes':d['working']['rowValueHashes'],
  'durableMatchesWorking':d['durable']['matchesWorking'],'raw_sha256':rawhash(n)}
def values(p): return sorted(p['rowValueHashes'],key=lambda r:(r['account'],r['type'],r['key']))

def checks(e,pixels=False):
 a=e['actions'];receipts={x['name']:x for x in a}
 assert len(a)==len(receipts)==43 and all(x['exit']==0 for x in a)
 assert sum(x['operation']=='inspect' for x in a)==18
 assert [x['args'] for x in a if x['operation']=='type']==[['zz'],['\b\b']]
 assert len(e['captures'])==9 and len(e['streams'])==3
 assert [len(e['streams'][n]['frames']) for n in STREAMS]==[56,57,57]
 for n,s in e['states'].items():
  assert s['raw_sha256']==receipts[n]['result_sha256'] and s['path']=='/main/feed'
  assert s['entry']==['capacitor://app.rorasocial.com/assets/index-CJbl8o7d.js']
 for n in ['half-focused-empty','full-focused-empty','reopened-half-focused','half-empty-restored']:
  s=e['states'][n];i=s['inputs'][0]
  assert s['scrollY']==s['htmlScrollTop']==s['offsetTop']==388
  assert s['visualHeight']==s['layoutHeight']==508 and s['sheet']['rect']['height']==460
  assert i['rect']=={'x':13,'y':456,'width':342,'height':44,'bottom':500}
  assert i['focused'] and i['valueLength']==i['selectionStart']==i['selectionEnd']==0
 assert e['states']['half-typed']['inputs'][0]['valueLength']==2
 assert e['states']['half-typed']['inputs'][0]['selectionStart']==e['states']['half-typed']['inputs'][0]['selectionEnd']==2
 assert e['states']['half-typed']['inputs'][0]['rect']==e['states']['half-focused-empty']['inputs'][0]['rect']
 for n in ['half-before-focus','full-before-focus','reopen-confirmed-half','half-after-done','reopened-keyboard-closed']:
  s=e['states'][n]; assert 'is-expanded' not in s['sheet']['class']
  assert s['sheet']['rect']['height']==424 and s['scrollY']==s['offsetTop']==0
 for n in ['full-confirmed-before-focus','reopen-half-before']:
  s=e['states'][n];assert 'is-expanded' in s['sheet']['class'] and s['sheet']['rect']['height']==848
 assert 'is-expanded' in e['states']['full-focused-empty']['sheet']['class']
 assert e['states']['after-full-close']['sheet']['rect'] is None
 for phase in ['before','after']:
  p=e['preservation'][phase]
  assert p['raw_sha256']==receipts[phase+'-preservation']['result_sha256']
  assert p['account']==28 and p['meStatus']==200 and p['byType']=={'draft':24}
  assert p['actions']==p['mutations']==0 and not p['unknownTypes'] and p['durableMatchesWorking']
  assert values(p)==values(e['preservation']['before'])
  target=next(r for r in p['rows'] if r['key']=='draft:comment:303:reader:3452')
  assert target['textChars']==0 and target['valueType']=='string'
  for k,h in p['hashes'].items():
   if k!='rora.recovery.v1': assert h==e['preservation']['before']['hashes'][k]
 assert e['preservation']['before']['hashes']['rora.recovery.v1']!=e['preservation']['after']['hashes']['rora.recovery.v1']
 c=e['cleanup'];assert c['raw_sha256']==receipts['settled-cleanup']['result_sha256']
 assert c['path']=='/main/feed' and not c['activeEditable'] and not c['dialogs'] and not c['settledDiagnostics']
 assert c['scrollY']==c['offsetTop']==c['inertCount']==0 and c['visualHeight']==896
 assert e['lockRelease']=={'ok':True,'holder':None}
 l=e['layout'];assert l['raw_sha256']==receipts['reopened-layout-styles']['result_sha256']
 assert l['resource']=={'key':'303:reader:3452','verseId':303,'workId':'3452'}
 assert all(n['transform']=='none' for n in l['chain'])
 s=next(n for n in l['chain'] if n['tag']=='SECTION')
 assert s['half']==s['full']=='460px' and 'height 0.26s' in s['transition']
 assert e['feedTarget']['verseId']==303 and e['feedTarget']['workId']==3452 and e['feedTarget']['recipe']=='reader'
 assert e['feedTarget']['raw_sha256']==receipts['feed-controls']['result_sha256']
 for n,r in e['streams'].items():
  assert r['raw_sha256']==receipts[n]['result_sha256']
  assert r['firstFrameReadyBeforeTap'] and r['recordStart']<r['tapStart']<r['tapEnd']
  assert r['recordExit']==r['tapExit']==0
  assert r['frames'][0]['receivedEpoch']<r['tapStart']<r['frames'][-1]['receivedEpoch']
  assert r['tapEnd']<r['frames'][-1]['receivedEpoch']
 for p in e['publishedCaptures']:
  assert sha((HERE/p['file']).read_bytes())==p['sha256']
  originals={f['file']:f['sha256'] for s in e['streams'].values() for f in s['frames']}
  originals.update({f['file']:f['sha256'] for f in e['captures']})
  assert originals[p['originalFile']]==p['sha256']
  if pixels: assert sample(HERE/p['file'],p['roi'])==p['bluePixels']
 bounds=[p['bluePixels']['bounds'] for p in e['publishedCaptures']]
 assert bounds[0][3]<912 and bounds[3][3]<912 # above actual field outline
 assert 912<bounds[1][1]<bounds[1][3]<1000 and 912<bounds[2][1]<bounds[2][3]<1000
 for p,h in PINS.items(): assert sha(blob(INPUT,p))==h
 for p,h in e['runtimeSourceHashes'].items(): assert sha(blob(R12,p))==h
 for p,h in e['probeHashes'].items(): assert sha((HERE/p).read_bytes())==h
 for p,h in e['runtimeTrees'].items():
  for c in [R12,INPUT]:assert subprocess.check_output(['git','rev-parse',c+':'+p],cwd=ROOT,text=True).strip()==h

published='--published' in sys.argv
if published:
 e=json.loads((HERE/'evidence.json').read_text())
 assert e['actions']==[json.loads(l) for l in (HERE/'actions.jsonl').read_text().splitlines()]
 checks(e,'--pixels' in sys.argv)
else:
 a=[json.loads(l) for l in (HERE/'actions.jsonl').read_text().splitlines()]
 assert all(sha((HERE/x['result']).read_bytes())==x['result_sha256'] for x in a)
 streams={}
 for n in STREAMS:
  d=json.loads((HERE/'private'/(n+'-result.json')).read_text())
  frames=[]
  for p in sorted((HERE/'private'/n).glob('*.jpg')):
   frames.append({'file':str(p.relative_to(HERE)),'sha256':sha(p.read_bytes()),'receivedEpoch':float(p.stem.split('-')[-1]),'bluePixels':sample(p,[48,700,62,1020])})
  assert len(frames)==d['record']['frames']
  streams[n]={**{k:d[k] for k in ['recordStart','firstFrameReadyBeforeTap','tapStart','tapEnd','tapExit','recordExit']},'raw_sha256':sha((HERE/'private'/(n+'-result.json')).read_bytes()),'frames':frames}
 captures=[]
 for src,dest,roi in PUBLIC:
  assert (HERE/src).read_bytes()==(HERE/dest).read_bytes()
  captures.append({'file':dest,'originalFile':src,'sha256':sha((HERE/dest).read_bytes()),'roi':roi,'bluePixels':sample(HERE/dest,roi),'published':True})
 e={'schema':1,'task':'imac-continue-after-source','execution':'imac-mvaurzep-gvauc','inputSource':INPUT,'sourceBase':INPUT,'installedR':R12,
  'device':{'model':'iPhone 11','os':'iOS 27.0 (24A437)','udid':'00008030-000C4D5C346B402E','transport':'USB','nativeInput':'WebDriverAgent 16.15.0 XCTest','points':[414,896],'pixels':[828,1792],'binding':'Carried prior device receipt; reused running WDA, no build/install.'},
  'labels':{'actions':'Native input except inspect. No JS focus, selection, style or value manipulation.','inspections':'Read-only JS geometry and metadata; not native-input evidence.','frames':'Native MJPEG, about10fps, lossy JPEG, host receipt timestamps. Not every rendered frame or exact compositor time.','pixels':'Blue-color ROI heuristic supports manual inspection of four unmodified published captures; not a generic caret detector.'},
  'actions':a,'states':{n:{**load(n),'raw_sha256':rawhash(n)} for n in STATES},
  'layout':{**load('reopened-layout-styles'),'raw_sha256':rawhash('reopened-layout-styles')},
  'feedTarget':{**load('feed-controls')['comments'][0],'raw_sha256':rawhash('feed-controls')},
  'preservation':{p:preservation(p+'-preservation') for p in ['before','after']},
  'cleanup':{**load('settled-cleanup'),'raw_sha256':rawhash('settled-cleanup')},
  'lockRelease':json.loads((HERE/'lock-release.json').read_text()),'streams':streams,'publishedCaptures':captures,
  'captures':[{'name':x['name'],'file':'private/'+x['name']+'.png','sha256':sha((HERE/'private'/(x['name']+'.png')).read_bytes())} for x in a if x['operation']=='screenshot'],
  'inputArtifactHashes':PINS,'runtimeSourceHashes':{p:sha(blob(R12,p)) for p in SOURCES},
  'probeHashes':{p:sha((HERE/p).read_bytes()) for p in PROBES},
  'runtimeTrees':{p:subprocess.check_output(['git','rev-parse',R12+':'+p],cwd=ROOT,text=True).strip() for p in ['rora-frontend','rora-frontend/ios','backend-logic']},
  'limits':[
   'Baseline reproduction only, not a fix, review clearance, candidate install or owner acceptance.',
   'Two half-mode samples reproduce misplaced caret; one full-mode sample does not. Exact first painted frame is not guaranteed.',
   'Only ordinary empty composer on Reader303/work3452; no IME, multiline, selection gestures, other recipes or edit/reply first-frame certification.',
   'Initial grip tap did not expand. full-before-focus/full-before-native names reflect intent; actual class/geometry remained half. A later native drag establishes full.',
   'Reopening retained expanded state. reopen-half-before name reflects intent; native collapse then confirms half before the repeat.',
   'Journal bytes/order changed after zz then native backspace/backspace. All24 values and four device binding hashes match; whole-journal equality is not claimed.',
   'No newline/Send/Save/social control was activated. Local zero pending actions/mutations is not a full network-write audit.',
   'No transient instrumentation, CSS intervention or candidate native adaptation was used; transition/caret linkage remains an inference.',
   'Four unmodified fixture images published; remaining frames/screenshots/raw receipts private. Published mode cannot rehash omitted material.'
  ]}
 checks(e,True)
 (HERE/'evidence.json').write_text(json.dumps(e,indent=2)+'\n')
print(json.dumps({'pass':True,'mode':'published summaries + capture hashes'+(' + pixel recomputation' if '--pixels' in sys.argv else '') if published else 'local raw receipts, frames and pixel recomputation','commands':43,'jsInspections':18,'states':13,'nativeStreams':3,'frameHashes':170,'nativeScreenshots':9,'publishedUnmodifiedCaptures':4,'draftValuesPreserved':24,'wholeJournalEqual':False,'inputArtifacts':4}))
