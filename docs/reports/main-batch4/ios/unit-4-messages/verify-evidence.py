"""Package this native observation and verify published sanitized receipts offline.

Default requires ignored raw local receipts. --published verifies committed
summaries and command bindings; it cannot independently re-inspect private PNGs.
No device connection, product action, build or dependency installation.
"""
from pathlib import Path
import hashlib
import json
import subprocess
import sys

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[4]
R12 = '8de78a8b100e91055ed02401c9864bdb53af21c2'
INPUT = '71fab4996b7b72099f44236a1b3a41dec483ed09'
PINS = {
 'docs/reports/main-batch4/ios/unit-3-share-search.md': '52b43e401908d1536f5f4d16dd0d3e689f34367b9cb1e186bf9be3b7af28cdc0',
 'docs/reports/main-batch4/ios/unit-3-share-search/evidence.json': '60f9cbdfed6aa098a551bd3600d3940d1cfbf5ef9a829622783907f114de9f16',
 'docs/reports/main-batch4/index.md': 'df329bf2db99dd1dd6f681e9aaa1c43e0eaecd864a68fd9331fde5669b66cd91',
}
SOURCES = ['rora-frontend/src/main/messages/MessagesSection.jsx',
 'rora-frontend/src/main/messages/components/LookIntoRail.jsx',
 'rora-frontend/src/main/MainShell.jsx',
 'rora-frontend/src/main/settings/SettingsPage.jsx',
 'rora-frontend/src/main/mobile/swipeGestures.js']
NAMES = ['dm-list','after-dm-left','after-dm-right','after-lookinto-right','after-lookinto-left',
 'library-dropdown-open','library-row-second-tap','library-inner-toggle-closed',
 'verses-before-messages','messages-from-verses','messages-menu-open','menu-after-right-swipe',
 'settings-open','messages-after-settings','messages-edge-right-result-state',
 'lookinto-scrolled','lookinto-return-position','final-surface']

def sha(data): return hashlib.sha256(data).hexdigest()
def read(name): return json.loads((HERE / (name + '-result.json')).read_text())
def blob(commit, path): return subprocess.check_output(['git','show',commit+':'+path],cwd=ROOT)
def checks(e):
 a = e['actions']; s = e['snapshots']; p = e['preservation']
 assert len(a) == 53 and len({r['name'] for r in a}) == len(a)
 assert all(r['exit'] == 0 for r in a)
 assert e['commandCount'] == len(a) and len(s) == 18
 actions = {r['name']:r for r in a}
 for name, value in s.items():
  assert value['raw_sha256'] == actions[name]['result_sha256']
  assert value['scrollY'] == 0
 def mode(name): return s[name]['mode']
 assert [mode(n) for n in ['dm-list','after-dm-left','after-dm-right','after-lookinto-right','after-lookinto-left']] == ['dms','dms','lookInto','lookInto','dms']
 assert all(s[n]['path'] == '/main/messages' and s[n]['historyIndex'] == 4 for n in NAMES[:8])
 def opens(name): return [r['index'] for r in s[name]['rows'] if r['expanded'] == 'true']
 assert opens('library-dropdown-open') == opens('library-row-second-tap') == [1]
 assert not opens('library-inner-toggle-closed')
 for name in ['library-dropdown-open','library-row-second-tap']:
  assert s[name]['nativeGroups'][0] == {'key':'v:303','rows':[{'verseId':303,'instanceKey':'v:303','recipeKey':'reader','threadId':'work:3452','surfaceKind':'work_discussion','workId':'3452','canPreview':True},{'verseId':303,'instanceKey':'v:303','recipeKey':'reader','threadId':'work:3449','surfaceKind':'work_discussion','workId':'3449','canPreview':True}]}
 expected = [('verses-before-messages','/main/verses',6),('messages-from-verses','/main/messages',7),('messages-menu-open','/main/messages',7),('menu-after-right-swipe','/main/messages',7),('settings-open','/settings',8),('messages-after-settings','/main/messages',7),('messages-edge-right-result-state','/main/messages',7)]
 for name,path,index in expected: assert (s[name]['path'],s[name]['historyIndex']) == (path,index)
 assert mode('menu-after-right-swipe') == mode('messages-after-settings') == 'dms'
 assert len(s['menu-after-right-swipe']['dialogs']) == 1
 assert mode('messages-edge-right-result-state') == 'lookInto'
 assert [s[n]['lookIntoScrollTop'] for n in ['lookinto-scrolled','lookinto-return-position']] == [512,0]
 assert [p[k]['account'] for k in ['before','after']] == [28,28]
 for phase in ['before','after']:
  x=p[phase]; assert x['meStatus']==200 and x['byType']=={'draft':24}
  assert x['actions']==x['mutations']==0 and not x['unknownTypes'] and x['durableMatchesWorking']
 assert p['before']['rowValueHashes']==p['after']['rowValueHashes']
 assert p['before']['hashes']==p['after']['hashes']
 assert p['before']['entries']==p['after']['entries']==['capacitor://app.rorasocial.com/assets/index-CJbl8o7d.js']
 f=s['final-surface']; assert f['path']=='/main/feed' and not f['activeEditable'] and not f['dialogs'] and f['inertCount']==0
 assert f['viewport']=={'height':896,'visualHeight':896,'offsetTop':0}
 assert not e['cleanup']['remainingSettled'] and len(e['cleanup']['removed'])==3
 assert len(e['captures'])==8 and all(c['published'] is False for c in e['captures'])
 for path,h in PINS.items(): assert sha(blob(INPUT,path))==h
 for path,h in e['runtimeSourceHashes'].items():
  assert sha(blob(R12,path))==h==sha((ROOT/path).read_bytes())
 for path,h in e['runtimeTrees'].items():
  assert subprocess.check_output(['git','rev-parse','HEAD:'+path],cwd=ROOT,text=True).strip()==h

if '--published' in sys.argv:
 e=json.loads((HERE/'evidence.json').read_text())
 assert e['actions']==[json.loads(l) for l in (HERE/'actions.jsonl').read_text().splitlines()]
 checks(e)
 print(json.dumps({'pass':True,'mode':'published sanitized receipts; private pixels not independently rechecked','commands':len(e['actions']),'snapshots':len(e['snapshots']),'privateCaptureHashes':len(e['captures']),'inputArtifacts':len(PINS),'draftValues':24}))
 sys.exit(0)

actions=[json.loads(l) for l in (HERE/'actions.jsonl').read_text().splitlines()]
assert all(sha((HERE/r['result']).read_bytes())==r['result_sha256'] for r in actions)

def state(name):
 d=read(name)
 pressed=[x['pressed'] for x in d['buttons'] if x['pressed'] is not None]
 mode='dms' if pressed==['true','false'] else 'lookInto' if pressed==['false','true'] else None
 lists=[x for x in d['core'] if x['class'].startswith('main-look-into-list')]
 return {**{k:d[k] for k in ['at','path','search','historyLength','historyIndex','historyStateKeys','scrollY','viewport','dialogs','activeTag','activeEditable','inertCount']},
  'mode':mode,'lookIntoScrollTop':lists[0]['scrollTop'] if lists else None,
  'rows':[{'index':i,'expanded':x['expanded'],'rect':x['rect']} for i,x in enumerate(x for x in d['core'] if 'main-look-into-row' in x['class'])],
  'nativeGroups':[g for g in (d.get('groups') or []) if all(r['surfaceKind']!='direct_message' for r in g['rows'])],
  'fields':[{'rect':x['rect'],'valueLength':x['valueLength']} for x in d['fields']],
  'raw_sha256':sha((HERE/(name+'-result.json')).read_bytes())}

def preservation(name):
 d=read(name);j=d['working']['journal']
 return {**{k:d[k] for k in ['at','account','meStatus','entries','hashes']},
  **{k:j[k] for k in ['byType','actions','mutations','unknownTypes']},
  'rowValueHashes':d['working']['rowValueHashes'],'durableMatchesWorking':d['durable']['matchesWorking'],
  'raw_sha256':sha((HERE/(name+'-result.json')).read_bytes())}

e={'schema':1,'task':'imac-continue-after-source','execution':'imac-mvar2n8h-0pwxt','inputSource':INPUT,
 'installedR':R12,'device':{'model':'iPhone 11','os':'iOS 27.0 (24A437)','udid':'00008030-000C4D5C346B402E','nativeInput':'WebDriverAgent 16.15.0 XCTest','transport':'USB','points':[414,896],'pixels':[828,1792]},
 'evidenceLabels':{'actions':'Native XCTest commands; command args are points','snapshots':'JavaScript inspection only after native commands','captures':'Unmodified native PNGs kept private because conversation previews are visible; hashes alone do not reproduce pixels'},
 'commandCount':len(actions),'actions':actions,'snapshots':{n:state(n) for n in NAMES},
 'preservation':{'before':preservation('before-preservation'),'after':preservation('final-preservation')},
 'cleanup':read('cleanup-inspector'),
 'captures':[{'name':r['name'],'localFile':'private/'+r['name']+'.png','sha256':sha((HERE/'private'/(r['name']+'.png')).read_bytes()),'published':False} for r in actions if r['operation']=='screenshot'],
 'inputArtifactHashes':PINS,'runtimeSourceHashes':{p:sha(blob(R12,p)) for p in SOURCES},
 'runtimeTrees':{p:subprocess.check_output(['git','rev-parse',R12+':'+p],cwd=ROOT,text=True).strip() for p in ['rora-frontend','rora-frontend/ios','backend-logic']},
 'limits':['No new build/install or runtime correction.','No per-conversation send/edit or local text entered; durable existing drafts inspected only.','Settings Back and menu scrim sampled; Profile/Verse-preview dismissal and no-history fallback not exercised.','One edge-start gesture observed, not comprehensive iOS edge or selection arbitration.','Dropdown final state reproduced; pointerdown/click ordering inferred from source, not an instrumented event trace.','Private PNG bytes are not published.','Look Into work preview/picker/remaining avatars and candidate rechecks remain.']}
checks(e)
(HERE/'evidence.json').write_text(json.dumps(e,indent=2)+'\n')
print(json.dumps({'pass':True,'commands':len(actions),'snapshots':len(NAMES),'privateCaptureHashes':len(e['captures']),'draftValuesPreserved':24,'allJournalAndBindingHashesEqual':True,'runtimeUnchanged':True}))
