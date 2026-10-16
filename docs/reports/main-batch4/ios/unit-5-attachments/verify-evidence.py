"""Verify native receipts locally, or published summaries without private pixels.

No phone connection, product mutation, build, dependency installation or upload.
"""
from pathlib import Path
import hashlib
import json
import re
import subprocess
import sys

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[4]
R12 = '8de78a8b100e91055ed02401c9864bdb53af21c2'
INPUT = 'a22849a500249081401b35e154734f5eca113d5e'
PINS = {
 'docs/reports/main-batch4/ios/unit-4-messages.md': 'a029ebadb8dde7fb77f3737a58fced34c9ba824a07d535372039b4cb679fde88',
 'docs/reports/main-batch4/ios/unit-4-messages/evidence.json': 'b03b962d5ff26b2b04471eebcb2fc2fa57983020d778c3b958d3eb6dd5b46b0c',
 'docs/reports/main-batch4/index.md': '688b4641efcc5013aee58f4b855e370e5fde5a6b7af32ca7c287e40f1db2f41e',
}
SOURCES = [
 'rora-frontend/src/platform/NativeFileInput.jsx',
 'rora-frontend/src/main/messages/components/MessageComposer.jsx',
 'rora-frontend/src/main/messages/components/AttachmentPicker.jsx',
 'rora-frontend/src/main/messages/MessagesSection.jsx',
 'rora-frontend/src/main/messages/lib/attachmentTypes.js',
 'rora-frontend/src/main/messages/lib/messageNormalize.js',
 'rora-frontend/src/main/contracts/attachmentTypes.test.mjs',
 'rora-frontend/ios/App/App/SceneDelegate.swift',
 'backend-logic/middlewares/multer.js',
 'backend-logic/shared/mediaClasses.js',
]
NAMES = ['messages-list','empty-dm-composer','after-photo-cancel','after-files-cancel',
 'returned-dm-list','final-surface','settled-feed-state','closed-notice-feed-state']
AX = ['attach-menu-tree','photo-library-tree','photo-two-selected-tree','attach-menu-second-tree','files-picker-tree']

def sha(data): return hashlib.sha256(data).hexdigest()
def blob(commit, path): return subprocess.check_output(['git','show',commit+':'+path],cwd=ROOT)
def read(name): return json.loads((HERE/(name+'-result.json')).read_text())
def raw_hash(name): return sha((HERE/(name+'-result.json')).read_bytes())
def walk(node):
 yield node
 for child in node.get('children',[]): yield from walk(child)

def native_controls(name):
 data=json.loads((HERE/'private'/(name+'.json')).read_text())
 allowed={'Photo Library','Take Photo or Video','Choose Files','Cancel','Done','Photos','Collections','Browse','Recents'}
 controls=[]
 for n in walk(data):
  label=n.get('label') or ''
  if n.get('isVisible')!='1' or n.get('type') not in ['Button','StaticText']: continue
  if label not in allowed and not label.startswith('Show Selected ('): continue
  # Omit all library filenames, timestamps, other-app locations and conversation labels.
  if label.startswith('Show Selected ('): label=re.match(r'Show Selected \(\d+\)',label).group()
  controls.append({'type':n['type'],'label':label,'rect':n['rect']})
 return {'controls':controls,'raw_sha256':sha((HERE/'private'/(name+'-result.json')).read_bytes())}

def state(name):
 d=read(name)
 return {**{k:d[k] for k in ['at','path','scrollY','visualHeight','offsetTop','activeEditable','inertCount','entry']},
  'fileInputs':[x for x in d['fields'] if x['type']=='file'],
  'composer':{k:d['composer'][k] for k in ['mode','canReply','canMedia','activeSending','canSend','textChars','files','cards']},
  'dialogs':d['dialogs'],'raw_sha256':raw_hash(name)}

def preservation(name):
 d=read(name); j=d['working']['journal']
 return {**{k:d[k] for k in ['at','account','meStatus','entries','hashes','path']},
  **{k:j[k] for k in ['byType','actions','mutations','unknownTypes']},
  'rowValueHashes':d['working']['rowValueHashes'],'durableMatchesWorking':d['durable']['matchesWorking'],
  'raw_sha256':raw_hash(name)}

def checks(e):
 a=e['actions']; s=e['snapshots']; p=e['preservation']
 assert len(a)==43 and len({r['name'] for r in a})==43 and all(r['exit']==0 for r in a)
 assert len(s)==8 and len(e['captures'])==11 and len(e['nativeControls'])==5
 receipts={r['name']:r for r in a}
 for n,v in {**s,**e['nativeControls']}.items(): assert v['raw_sha256']==receipts[n]['result_sha256']
 for n in ['empty-dm-composer','after-photo-cancel','after-files-cancel']:
  x=s[n]; c=x['composer']; f=x['fileInputs'][0]
  assert x['path']=='/main/messages' and not x['activeEditable'] and not x['dialogs']
  assert c=={'mode':'main','canReply':True,'canMedia':True,'activeSending':False,'canSend':False,'textChars':0,'files':[],'cards':[]}
  assert f['multiple'] is True and f['selectedFiles']==0
  assert 'video/quicktime' in f['accept'] and '.pdf' not in f['accept']
 labels=lambda n: [x['label'] for x in e['nativeControls'][n]['controls']]
 assert all(x in labels('attach-menu-tree') for x in ['Photo Library','Take Photo or Video','Choose Files'])
 assert 'Show Selected (2)' in labels('photo-two-selected-tree')
 assert 'Cancel' in labels('photo-library-tree') and 'Cancel' in labels('files-picker-tree')
 for phase in ['before','interim','after']:
  q=p[phase]; assert q['account']==28 and q['meStatus']==200 and q['byType']=={'draft':24}
  assert q['actions']==q['mutations']==0 and not q['unknownTypes'] and q['durableMatchesWorking']
  assert q['rowValueHashes']==p['before']['rowValueHashes'] and q['hashes']==p['before']['hashes']
  assert q['entries']==['capacitor://app.rorasocial.com/assets/index-CJbl8o7d.js']
 assert s['settled-feed-state']['dialogs'] and s['settled-feed-state']['inertCount']==2
 final=s['closed-notice-feed-state']
 assert final['path']=='/main/feed' and not final['activeEditable'] and not final['dialogs'] and final['inertCount']==0
 assert final['scrollY']==0 and final['visualHeight']==896 and final['offsetTop']==0
 assert not e['cleanup']['settledDiagnostics'] and not e['cleanup']['dialogs'] and e['cleanup']['inertCount']==0
 assert e['lockRelease']['ok'] and e['lockRelease']['holder'] is None
 assert all(c['published'] is False for c in e['captures'])
 for path,h in PINS.items(): assert sha(blob(INPUT,path))==h
 for path,h in e['runtimeSourceHashes'].items(): assert sha(blob(R12,path))==h==sha((ROOT/path).read_bytes())
 for path,h in e['runtimeTrees'].items():
  assert subprocess.check_output(['git','rev-parse','HEAD:'+path],cwd=ROOT,text=True).strip()==h
 test=(HERE/'attachment-contract-tests.txt').read_text()
 assert '# tests 9\n' in test and '# pass 9\n' in test and '# fail 0\n' in test
 draft=json.loads((HERE/'draft-inspection.json').read_text())
 assert draft['pass'] and draft['count']==8 and draft['source']==R12
 for path,h in e['offlineReceiptHashes'].items(): assert sha((HERE/path).read_bytes())==h

if '--published' in sys.argv:
 e=json.loads((HERE/'evidence.json').read_text())
 assert e['actions']==[json.loads(l) for l in (HERE/'actions.jsonl').read_text().splitlines()]
 checks(e)
 print(json.dumps({'pass':True,'mode':'published summaries; private captures/raw native trees not independently re-inspected','commands':43,'snapshots':8,'nativeTrees':5,'privateCaptureHashes':11,'draftValues':24,'inputArtifacts':3}))
 sys.exit(0)

actions=[json.loads(l) for l in (HERE/'actions.jsonl').read_text().splitlines()]
assert all(sha((HERE/r['result']).read_bytes())==r['result_sha256'] for r in actions)
e={'schema':1,'task':'imac-continue-after-source','execution':'imac-mvas28oc-izkqq','inputSource':INPUT,
 'installedR':R12,'device':{'model':'iPhone 11','os':'iOS 27.0 (24A437)','udid':'00008030-000C4D5C346B402E','nativeInput':'WebDriverAgent 16.15.0 XCTest','transport':'USB','points':[414,896],'pixels':[828,1792]},
 'evidenceLabels':{'actions':'Native XCTest commands in points; inspection entries are read-only JS','snapshots':'JavaScript inspection after native commands, not native input','nativeControls':'Sanitized accessibility controls; raw trees remain private','captures':'Unmodified native PNGs private due to conversations/photo library/files; hashes do not reproduce pixels'},
 'actions':actions,'snapshots':{n:state(n) for n in NAMES},'nativeControls':{n:native_controls(n) for n in AX},
 'preservation':{'before':preservation('before-preservation'),'interim':preservation('final-preservation'),'after':preservation('returned-preservation')},
 'cleanup':read('returned-cleanup'),'lockRelease':json.loads((HERE/'lock-release.json').read_text()),
 'captures':[{'name':r['name'],'localFile':'private/'+r['name']+'.png','sha256':sha((HERE/'private'/(r['name']+'.png')).read_bytes()),'published':False} for r in actions if r['operation']=='screenshot'],
 'inputArtifactHashes':PINS,'runtimeSourceHashes':{p:sha(blob(R12,p)) for p in SOURCES},
 'runtimeTrees':{p:subprocess.check_output(['git','rev-parse',R12+':'+p],cwd=ROOT,text=True).strip() for p in ['rora-frontend','rora-frontend/ios','backend-logic']},
 'offlineReceiptHashes':{p:sha((HERE/p).read_bytes()) for p in ['attachment-contract-tests.txt','draft-inspection.json']},
 'limits':['No new build/install/runtime change or 50 MB support claimed.',
 'Two picker selections cancelled before Done; no owner asset delivered to the composer or uploaded.',
 'Nonempty composer preservation on picker cancel and selected-image/video preview remain unverified on device.',
 'No Channel Hub, other Look Into composer, document filename roundtrip, native large-file memory, aggregate upload, or send test.',
 'Initial photo-picker PNG preceded its presentation; settled PNG and AX retained separately.',
 'Feed read timed out on return. Notice captured and closed; cause not investigated, no retry/mutation replay.',
 'Private PNGs/AX are not published. Published mode validates summaries and hashes, not independent native pixel observation.']}
checks(e)
(HERE/'evidence.json').write_text(json.dumps(e,indent=2)+'\n')
print(json.dumps({'pass':True,'mode':'local raw receipt verification','commands':43,'snapshots':8,'nativeTrees':5,'privateCaptureHashes':11,'draftValuesPreserved':24,'allJournalAndBindingHashesEqual':True,'runtimeUnchanged':True}))
