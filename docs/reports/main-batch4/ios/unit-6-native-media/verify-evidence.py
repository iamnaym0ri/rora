"""Verify local receipts or published, sanitized evidence. No network or device access.

Published mode does not reproduce private screenshots, raw React state, or HTTP responses.
It checks their hashes, provenance labels, source pins and the consistency of summaries.
"""
from pathlib import Path
from urllib.parse import urlparse
import hashlib
import json
import subprocess
import sys

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[4]
R12 = '8de78a8b100e91055ed02401c9864bdb53af21c2'
BASE = '9d73fa0e610b6e0efd49c3588695ca2d3db74887'
INPUT = '0f5dcf68bdade33fd6af723b69c52f285e0a6342'
PINS = {
 'docs/reports/main-batch4/ios/unit-5-attachments.md': '552151736cd7d6b3f1b342be5000027abf146911f5713496891f7085dbeac6de',
 'docs/reports/main-batch4/ios/unit-5-attachments/evidence.json': '57f2177717d373b1ac65264bd5b94f10451a35b0f224c60cd3179d77bbed10c0',
 'docs/reports/main-batch4/ios/unit-5-attachments/verification.json': 'e14ae448a49d59820de095dca1df2224982bd36bc21c5d61a68e158ae44d0dda',
 'docs/reports/main-batch4/index.md': '2eb26e5a9ec7412aa9fda3a43efbb5032347d0e6344fa656603d92d9a35a5a6e',
}
SOURCES = [
 'rora-frontend/src/main/messages/components/LookIntoNativeConversation.jsx',
 'rora-frontend/src/main/messages/lib/lookIntoCommunication.js',
 'rora-frontend/src/main/messages/MessagesSection.jsx',
 'rora-frontend/src/blocks/features/showcase/showcaseImage.js',
 'rora-frontend/src/blocks/features/showcase/showcaseMedia.js',
 'rora-frontend/src/blocks/features/showcase/useShowcaseRuntime.js',
 'rora-frontend/src/platform/useProtectedMedia.js',
 'rora-frontend/src/components/media/ProtectedImage.jsx',
 'backend-logic/roraArch/services/lookIntoCommunicationService.js',
 'backend-logic/verseArch/recipes/showcaseRuntimeService.js',
 'backend-logic/verseArch/recipes/showcaseRoutes.js',
]
STATES = ['look-into-inventory','caser-position','caser-dropdown-state',
 'makimaa-discussion-state','caser-preview-state','caser-verse-preview-state',
 'returned-from-verse','final-surface']

def sha(data): return hashlib.sha256(data).hexdigest()
def blob(commit, path): return subprocess.check_output(['git','show',commit+':'+path],cwd=ROOT)
def load(name): return json.loads((HERE/(name+'-result.json')).read_text())
def raw_hash(name): return sha((HERE/(name+'-result.json')).read_bytes())
def source(src):
 if not src: return None
 u=urlparse(src)
 return {'scheme':u.scheme,'host':u.netloc,'sha256':sha(src.encode()),
         'path':u.path if u.scheme=='https' and '/media/v1/o/' not in u.path else None}
def image(n):
 return {**{k:v for k,v in n.items() if k not in ['src','currentSrc']},'source':source(n.get('src'))}
def state(name):
 d=load(name)
 # Only the named work, no private DM IDs, other work descriptions, or message bodies.
 g=next((g for g in (d['groups'] or []) if g['key']=='v:195'),None)
 return {**{k:d[k] for k in ['at','path','search','entry','scrollY','viewport','target','header','dialogs','activeEditable','inertCount']},
   'fixtureGroup':g,'messageCount':d.get('messageCount'),
   'authors':[{'id':m['id'],'senderSubaccountId':m.get('senderSubaccountId'),'avatar':source(m.get('senderPfp'))} for m in d.get('authors',[])],
   'images':[image(n) for n in d['images']], 'raw_sha256':raw_hash(name)}
def preservation(name):
 d=load(name); j=d['working']['journal']
 return {**{k:d[k] for k in ['at','path','account','meStatus','entries','hashes']},
   **{k:j[k] for k in ['byType','actions','mutations','unknownTypes']},
   'rowValueHashes':d['working']['rowValueHashes'],'durableMatchesWorking':d['durable']['matchesWorking'],
   'raw_sha256':raw_hash(name)}

def checks(e):
 actions=e['actions']; receipts={a['name']:a for a in actions}
 assert len(actions)==len(receipts)==40 and all(a['exit']==0 for a in actions)
 assert len(e['captures'])==11 and all(not c['published'] for c in e['captures'])
 for name,s in e['states'].items(): assert s['raw_sha256']==receipts[name]['result_sha256']
 for name,s in [('makimaa-authorized-work-read',e['workRead']),('after-work-read',e['afterWorkRead']),('makimaa-work-surface',e['workSurface'])]:
  assert s['raw_sha256']==receipts[name]['result_sha256']
 for name,s in [('before-preservation',e['preservation']['before']),('after-preservation',e['preservation']['after'])]:
  assert s['raw_sha256']==receipts[name]['result_sha256']
 assert e['cleanup']['raw_sha256']==receipts['settled-cleanup']['result_sha256']
 inventory=e['states']['look-into-inventory']['fixtureGroup']['rows'][0]
 for t in [inventory,e['states']['makimaa-discussion-state']['target'],e['states']['returned-from-verse']['target']]:
  assert (t['verseId'],t['workId'],t['recipeKey'],t['surfaceKind'])==(195,'1943','showcase_wall','work_discussion')
  assert t['capabilities']['canMarkRead'] is False
  assert t['nativeKeys']==['recipeFamily','statement','medium','year','series']
 s=e['states']['makimaa-discussion-state']; h=s['header'][0]
 assert len(s['header'])==1 and h['imageCount']==0 and h['svgCount']==1
 assert h['rect']['height']==92.5625 and s['messageCount']==4
 assert all(m['senderSubaccountId']==270 for m in s['authors'])
 assert len(s['images'])==4 and all(n['naturalWidth']==n['naturalHeight']==736 for n in s['images'])
 w=e['workRead']; assert w['status']==200 and w['workId']=='1943' and w['imageKind']=='legacy_public'
 assert w['coverResourceId'] is None and w['viewCount']==1
 assert w['media']['status']==404 and 'decoded' not in w['media']
 assert len(w['resourceIds'])==1
 failed=[n for n in e['workSurface']['images'] if n['alt']=='Makimaa']
 assert len(failed)==1 and failed[0]['decoded'] is False and failed[0]['naturalWidth']==0
 assert failed[0]['source']==w['imageSource'] and failed[0]['mediaState']=='ready'
 after=e['afterWorkRead']; assert after['status']==200 and after['viewCount']==1 and after['workId']=='1943'
 assert after['workImageSource']==w['imageSource']
 for phase in ['before','after']:
  p=e['preservation'][phase]; assert p['account']==28 and p['meStatus']==200 and p['byType']=={'draft':24}
  assert p['actions']==p['mutations']==0 and not p['unknownTypes'] and p['durableMatchesWorking']
  assert p['rowValueHashes']==e['preservation']['before']['rowValueHashes']
  assert p['hashes']==e['preservation']['before']['hashes']
  assert p['entries']==['capacitor://app.rorasocial.com/assets/index-CJbl8o7d.js']
 c=e['cleanup']; assert c['path']=='/main/feed' and not c['activeEditable'] and not c['dialogs']
 assert c['scrollY']==c['offsetTop']==c['inertCount']==0 and c['visualHeight']==896 and not c['settledDiagnostics']
 assert e['lockRelease']=={'ok':True,'holder':None}
 for path,h in PINS.items(): assert sha(blob(INPUT,path))==h
 for path,h in e['runtimeSourceHashes'].items(): assert sha(blob(R12,path))==h
 for path,h in e['runtimeTrees'].items():
  for commit in [R12,BASE]: assert subprocess.check_output(['git','rev-parse',commit+':'+path],cwd=ROOT,text=True).strip()==h
 for p,h in e['contractReceiptHashes'].items(): assert sha((HERE/p).read_bytes())==h
 assert '14/14 passed' in (HERE/'showcase-contract.txt').read_text()
 assert 'look-into communication contract: ok' in (HERE/'look-into-contract.txt').read_text()
 assert e['navigationSideEffects']['viewTrackingSourcePresent'] is True
 assert e['navigationSideEffects']['networkWriteAbsenceProven'] is False

if '--published' in sys.argv:
 e=json.loads((HERE/'evidence.json').read_text())
 assert e['actions']==[json.loads(l) for l in (HERE/'actions.jsonl').read_text().splitlines()]
 checks(e)
 print(json.dumps({'pass':True,'mode':'published summary consistency; private pixels/raw responses not independently reproduced','commands':40,'states':8,'privateCaptures':11,'draftValues':24,'inputArtifacts':4}))
 sys.exit(0)

actions=[json.loads(l) for l in (HERE/'actions.jsonl').read_text().splitlines()]
assert all(sha((HERE/a['result']).read_bytes())==a['result_sha256'] for a in actions)
r=load('makimaa-authorized-work-read'); w=r['metadata']['work']; after=load('after-work-read'); ws=load('makimaa-work-surface')
e={'schema':1,'task':'imac-continue-after-source','execution':'imac-mvaszyf1-ch3rq','inputSource':INPUT,'sourceBase':BASE,'installedR':R12,
 'device':{'model':'iPhone 11','os':'iOS 27.0 (24A437)','udid':'00008030-000C4D5C346B402E','nativeInput':'WebDriverAgent 16.15.0 XCTest','transport':'USB','points':[414,896],'pixels':[828,1792]},
 'labels':{'actions':'Native input except inspect; no JS navigation/input','states':'Read-only JS after native actions; no claim these are native input','workRead':'Credentialed GET from existing phone session via Web Inspector; no created session','captures':'Private unmodified PNGs; hashes do not reproduce pixels'},
 'actions':actions,'states':{name:state(name) for name in STATES},
 'workRead':{'at':r['metadata']['at'],'path':r['metadata']['path'],'status':r['metadata']['status'],'workId':w['id'],'workKeys':r['metadata']['workKeys'],
  'imageKind':w['image']['kind'],'imageSource':source(w['image']['src']),'coverResourceId':w['showcase']['coverResourceId'],'resourceIds':w['showcase']['resourceIds'],
  'artistSubaccountId':w['artist']['subaccountId'],'viewCount':w['viewCount'],'media':r['media'],'raw_sha256':raw_hash('makimaa-authorized-work-read')},
 'workSurface':{'at':ws['at'],'path':ws['path'],'search':ws['search'],'images':[image(n) for n in ws['images']],'raw_sha256':raw_hash('makimaa-work-surface')},
 'afterWorkRead':{**after,'workImageSource':source(after['workImageSource']),'raw_sha256':raw_hash('after-work-read')},
 'navigationSideEffects':{'viewTrackingSourcePresent':True,'networkWriteAbsenceProven':False,'viewCountBefore':1,'viewCountAfter':1,
  'note':'Enter Verse opened native work, not Verse preview. Existing entry telemetry and automatic view POST paths can run. No social control submitted. Empty performance list is not proof of no requests; no rollback/replay attempted.'},
 'preservation':{'before':preservation('before-preservation'),'after':preservation('after-preservation')},
 'cleanup':{**load('settled-cleanup'),'raw_sha256':raw_hash('settled-cleanup')},'lockRelease':json.loads((HERE/'lock-release.json').read_text()),
 'captures':[{'name':a['name'],'localFile':'private/'+a['name']+'.png','sha256':sha((HERE/'private'/(a['name']+'.png')).read_bytes()),'published':False} for a in actions if a['operation']=='screenshot'],
 'inputArtifactHashes':PINS,'runtimeSourceHashes':{p:sha(blob(R12,p)) for p in SOURCES},
 'runtimeTrees':{p:subprocess.check_output(['git','rev-parse',R12+':'+p],cwd=ROOT,text=True).strip() for p in ['rora-frontend','rora-frontend/ios','backend-logic']},
 'contractReceiptHashes':{p:sha((HERE/p).read_bytes()) for p in ['showcase-contract.txt','look-into-contract.txt']},
 'limits':['R12 reproduction only; no new runtime/build/install/deploy.',
 'Work image byte availability through a corrected authorized gateway is unverified. Resource-only endpoint404 is expected for null coverResourceId.',
 'Header preview and legacy media corrections require shared client/server work; no fixture patch or hostname replacement.',
 'Verse preview author and other Reader personas remain for a later unit; Caser author270 is the current persona, not beyond-owner coverage.',
 'Native info button opened Conversation details; Enter Verse opened work detail. Retained action names are preliminary labels, not assertions of route.',
 'Native work detail has automatic view tracking. Count stayed1; journal0 is local durable work, not proof of zero server writes.',
 'DOM geometry includes mounted offscreen nodes and does not itself prove occlusion or accessibility isolation.',
 'Private screenshots/AX/raw response contents excluded; published verifier checks summaries and hashes only.']}
checks(e)
(HERE/'evidence.json').write_text(json.dumps(e,indent=2)+'\n')
print(json.dumps({'pass':True,'mode':'local raw receipt verification','commands':40,'states':8,'privateCaptures':11,'draftValuesPreserved':24,'inputArtifacts':4,'runtimeUnchanged':True}))
