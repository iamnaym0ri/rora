"""Reconcile bounded native receipts. Published mode cannot reobserve private captures."""
from pathlib import Path
import hashlib,json,subprocess,sys,shutil
HERE=Path(__file__).resolve().parent
ROOT=next(p for p in HERE.parents if (p/'.git').exists())
R12='8de78a8b100e91055ed02401c9864bdb53af21c2'
BASE='cb7483146b90c515217aba1e3c196439d26387b5'
sha=lambda b:hashlib.sha256(b).hexdigest()
def read(p):return json.loads((HERE/p).read_text())
def git(*args):return subprocess.check_output(['git',*args],cwd=ROOT)
def walk(n):
 yield n
 for c in n.get('children',[]):yield from walk(c)
BG=['Open Search users','Open Friends Corner','Open menu','Feed','Messages','Verse Hub','Overview','Profile']
FG=['Join the discussion','Expand discussion','Collapse discussion','Close','Close overlay','Select','Select All','Copy','Cut','Paste']
def ax_summary(p):
 nodes=list(walk(read(p)))
 match=lambda n:n.get('label') in BG+FG or str(n.get('label','')).startswith('Open inbox')
 controls=[{k:n.get(k) for k in ['type','label','frame','isVisible','isAccessible','isEnabled']} for n in nodes if match(n)]
 return {'nodes':len(nodes),'controls':controls,'backgroundLabels':[n['label'] for n in controls if n['label'] in BG or n['label'].startswith('Open inbox')]}
def rows(d):return {(str(r['account']),r['type'],r['key']):r['valueHash'] for r in d['working']['rowValueHashes']}
def bind(d):return {k:v for k,v in d['hashes'].items() if k!='rora.recovery.v1'}
A=[json.loads(line) for line in (HERE/'actions.jsonl').read_text().splitlines()]
if '--refresh' in sys.argv:
 inspections={r['name']:read(r['result']) for r in A if r['operation']=='inspect'}
 states={k:v for k,v in inspections.items() if k not in ['before-preservation','after-preservation','settled-cleanup']}
 before=inspections['before-preservation'];after=inspections['after-preservation']
 captures=[];axs={}
 for r in A:
  if r['operation']=='screenshot':
   f='private/'+r['name']+'.png';captures.append({'name':r['name'],'file':f,'sha256':sha((HERE/f).read_bytes())})
  elif r['operation']=='source':
   f='private/'+r['name']+'.json';axs[r['name']]={'file':f,'sha256':sha((HERE/f).read_bytes()),'summary':ax_summary(f)}
 published={}
 (HERE/'captures').mkdir(exist_ok=True)
 for name in ['focused-empty-capture','selection-menu-capture','full-detent-capture','returned-feed-capture']:
  src=HERE/'private'/(name+'.png');dst=HERE/'captures'/(name+'.png');shutil.copyfile(src,dst);assert src.read_bytes()==dst.read_bytes();published[str(dst.relative_to(HERE))]=sha(dst.read_bytes())
 scripts=['state.js','../unit-8-caret/drive.py','../unit-9-selection-isolation/modal-state.js','../unit-1-native/preservation.js','../unit-5-attachments/settled-cleanup.js']
 runtime=['rora-frontend/src/main/mobile/useModalFocus.js','rora-frontend/src/main/mobile/MobileOverlayPrimitives.jsx','rora-frontend/src/main/mobile/useBodyScrollLock.js','rora-frontend/src/main/feed/MainCommentsSheet.jsx']
 e={'task':'imac-continue-after-source','execution':'imac-mvbhv5q3-5pd0z','input':read('input-pins.json'),'sourceBase':BASE,'installedBinding':{'acceptedR':R12,'observedEntry':'capacitor://app.rorasocial.com/assets/index-CJbl8o7d.js','freshBinaryRehash':False},
 'device':{'model':'iPhone11','os':'iOS27.0 (24A437)','udid':'00008030-000C4D5C346B402E','transport':'USB','nativeInput':'WDA16.15.0 XCTest','points':[414,896],'pixels':[828,1792],'binding':'Carried device binding; reused live WDA health; no build/install.'},
 'readiness':{'initialState':read('initial-app-state-result.json'),'initialCaptureObservation':'Unlocked Home screen, no active app or OS prompt. Resumed Rora with authorized native activate; settled on Profile, then native Feed navigation.','wda':{'version':read('initial-status-result.json')['wda']['build']['version'],'ready':read('initial-status-result.json')['wda']['ready']}},
 'actions':A,'states':states,'preservation':{'before':before,'after':after,'valuesEqual':rows(before)==rows(after),'bindingsEqual':bind(before)==bind(after),'journalEqual':before['working']['hash']==after['working']['hash']},'cleanup':inspections['settled-cleanup'],'nativeAx':axs,'captures':captures,'publishedCaptures':published,'lockRelease':read('lock-release.json'),
 'probeSha256':{p:sha((HERE/p).read_bytes()) for p in scripts},'runtimeSourceSha256':{p:sha(git('show',R12+':'+p)) for p in runtime},
 'runtimeTrees':{p:git('rev-parse',BASE+':'+p).decode().strip() for p in ['rora-frontend','rora-frontend/ios','backend-logic','shared','infra','embed-worker']},
 'recordingLimits':['First driver session stopped before screenshot execution on duplicate focused-empty result name (an inspection had used it); no file overwritten, input not repeated. Lock reacquired; subsequent names unique.','full-reopened-* names record the attempted handle tap: measured half424pt, not full. Subsequent native drag reached full848pt.','Native long press and follow-up tap moved insertion caret but did not present a selection menu. No selected range, clipboard or VoiceOver/IME setting manipulation.','JS probes read geometry/selection/state only. AX tree snapshots are not VoiceOver navigation. Sampled absence of controls is not exhaustive accessibility/touch isolation proof.','No explicit social/send/like/save/share/delete/report action; local operation counts are not an HTTP-write audit. App resume and automatic existing traffic are not claimed write-free.','Whole journal hash changed after temporary typing; value hashes and four bindings preserved. No full metadata equality claim.','Private Home/Profile captures and raw AX trees are not independently reproduced by published mode. Four selected original PNGs are published unchanged.']}
 (HERE/'evidence.json').write_text(json.dumps(e,indent=2)+'\n')
e=read('evidence.json');assert A==e['actions'] and all(r['exit']==0 for r in A)
assert len({r['name'] for r in A})==len(A)
assert e['lockRelease']==read('lock-release.json')=={'ok':True,'holder':None}
for p,h in e['input']['pins'].items():assert sha(git('show',e['input']['source']+':docs/reports/main-batch4/'+p))==h
for p,h in e['probeSha256'].items():assert sha((HERE/p).read_bytes())==h
for p,h in e['runtimeSourceSha256'].items():assert sha(git('show',R12+':'+p))==h and sha(git('show',BASE+':'+p))==h
for p,h in e['runtimeTrees'].items():
 for c in [BASE,e['input']['source'],R12]:assert git('rev-parse',c+':'+p).decode().strip()==h
S=e['states'];before=e['preservation']['before'];after=e['preservation']['after']
for d in [before,after]:
 assert d['account']==28 and d['meStatus']==200 and d['durable']['matchesWorking'] and d['durable']['hash']==d['working']['hash']
 assert d['working']['journal']['actions']==d['working']['journal']['mutations']==0
 assert d['working']['journal']['unknownTypes']==[] and len(d['working']['rowValueHashes'])==24
 assert e['installedBinding']['observedEntry'] in d['entries']
assert rows(before)==rows(after) and bind(before)==bind(after) and before['working']['hash']!=after['working']['hash']
assert e['preservation']['valuesEqual'] and e['preservation']['bindingsEqual'] and e['preservation']['journalEqual'] is False
for n in ['identity-before-typing','focused-empty','temporary-text-state','native-repositioned-caret','middle-insertion-state','end-before-clear','cleared-empty-state','keyboard-dismissed-state','body-scrolled-state','full-reopened-state','full-detent-state']:
 d=S[n];assert d['resource']['key']=='303:reader:3452' and d['inertCount']==33 and all(b['inert'] for b in d['background'])
for n,l,s in [('identity-before-typing',0,0),('focused-empty',0,0),('temporary-text-state',10,10),('native-repositioned-caret',10,4),('middle-insertion-state',11,5),('end-before-clear',11,11),('cleared-empty-state',0,0)]:
 d=S[n]['input'];assert d['length']==l and d['selectionStart']==d['selectionEnd']==s,(n,d)
assert S['focused-empty']['scrollY']==S['temporary-text-state']['scrollY']==388
assert S['keyboard-dismissed-state']['scrollY']==0 and S['keyboard-dismissed-state']['sheet']['rect']['height']==424
assert [d['scrollTop'] for d in S['body-scrolled-state']['scrollers'] if d['class']=='main-mobile-sheet-body']==[152] and S['body-scrolled-state']['scrollY']==0
assert S['full-reopened-state']['sheet']['rect']['height']==424
assert S['full-detent-state']['sheet']['rect']['height']==848 and S['full-detent-state']['input']['length']==0
for n in ['after-scrim-dismissal','after-full-close-state']:
 d=S[n];assert d['sheet'] is None and d['path']=='/main/feed' and d['inertCount']==d['scrollY']==0 and d['dialogs']==[] and d['active']['class']=='main-feed-packet-shell'
for n in ['half-modal-ax','focused-empty-ax','selection-menu-ax','caret-context-ax','full-reopened-ax','full-detent-ax']:assert e['nativeAx'][n]['summary']['backgroundLabels']==[],n
for n in ['feed-ax-before','after-scrim-dismissal-ax']:assert 'Open Search users' in e['nativeAx'][n]['summary']['backgroundLabels']
assert e['cleanup']['path']=='/main/feed' and e['cleanup']['scrollY']==e['cleanup']['inertCount']==e['cleanup']['offsetTop']==0 and e['cleanup']['visualHeight']==896 and e['cleanup']['dialogs']==e['cleanup']['settledDiagnostics']==[] and not e['cleanup']['activeEditable']
typed=[r['args'] for r in A if r['operation']=='type'];assert typed==[['alpha beta'],['z'],['\b'*11]]
for p,h in e['publishedCaptures'].items():assert sha((HERE/p).read_bytes())==h
published='--published' in sys.argv
if not published:
 for r in A:
  assert sha((HERE/r['result']).read_bytes())==r['result_sha256'],r['name']
  if r['operation']=='inspect':
   expected=before if r['name']=='before-preservation' else after if r['name']=='after-preservation' else e['cleanup'] if r['name']=='settled-cleanup' else S[r['name']]
   assert read(r['result'])==expected
 for c in e['captures']:assert sha((HERE/c['file']).read_bytes())==c['sha256']
 for c in e['nativeAx'].values():assert sha((HERE/c['file']).read_bytes())==c['sha256'] and ax_summary(c['file'])==c['summary']
result={'passed':True,'mode':'published summaries plus four original PNG hashes' if published else 'local raw receipts and private captures','commands':len(A),'inspections':sum(r['operation']=='inspect' for r in A),'nativeAxSnapshots':len(e['nativeAx']),'captureHashes':len(e['captures']),'publishedOriginalPngs':len(e['publishedCaptures']),'inputArtifacts':len(e['input']['pins']),'preservedDraftValues':24,'preservedBindingHashes':4,'wholeJournalUnchanged':False,'lockReleased':True,'nativeSelectionRangeOrVoiceOverCertified':False}
if not published:(HERE/'verification.json').write_text(json.dumps(result,indent=2)+'\n')
print(json.dumps(result))
