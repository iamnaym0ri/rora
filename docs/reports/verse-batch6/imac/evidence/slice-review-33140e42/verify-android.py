from pathlib import Path
import json,hashlib,subprocess
E=Path(__file__).resolve().parent;A=E/'android/evidence/command-containment';checks=[]
def check(name,ok):
 assert ok,name
 checks.append(name)
def git(*a):return subprocess.check_output(['git',*a],text=True).strip()
source='33140e421e87ad3996753f6cf3daf07f6f0194b3';build='a9e801abfb28cd62939abc6d25e8a25840777ab5';base='15ed3a31aa06bc039cf40b9653e7e8c34a19ccce'
v=json.loads((A/'verification.json').read_text())
for f in v['files']:check('hash '+f['name'],hashlib.sha256((A/f['name']).read_bytes()).hexdigest()==f['sha256'])
for p in ['rora-frontend','rora-frontend/src','rora-frontend/android','rora-frontend/ios','backend-logic','shared']:check('publication/build '+p,git('rev-parse',source+':'+p)==git('rev-parse',build+':'+p))
check('product delta only scoped CSS',git('diff','--name-only',base,source,'--','rora-frontend/src','rora-frontend/android','rora-frontend/ios','backend-logic','shared')=='rora-frontend/src/verse-reader-phone.css')
check('12 added CSS lines',git('diff','--numstat',base,source,'--','rora-frontend/src/verse-reader-phone.css').startswith('12\t0\t'))
expected=['index','overview','insights','logs','resources','recipe','analytics','members','moderation','design','setup','diagnostics','identity-editor'];summary=[]
for palette in ['night','daylight']:
 for scale in [100,200]:
  name=f'{palette}-{scale}';b=json.loads((A/f'browser-{name}.json').read_text());check(name+' browser names',[r['name'] for r in b['results']]==expected)
  s=json.loads((A/f'{name}-sweep.json').read_text());check(name+' native names',[r['name'] for r in s['results']]==expected)
  count=0
  for page in expected:
   d=json.loads((A/f'{name}-{page}.json').read_text());check(name+' '+page+' no inset failures',len(d['rows'])>0 and not d['failures'] and d['outer']==0)
   check(name+' '+page+' direct bounds',all(r['left']>=r['allowedLeft']-1 and r['right']<=r['allowedRight']+1 for r in d['rows']))
   check(name+' '+page+' capture',(A/f'{name}-{page}.png').read_bytes().startswith(b'\x89PNG\r\n\x1a\n'));count+=len(d['rows'])
  p=json.loads((A/f'{name}-recipe.json').read_text());h=next(r for r in p['rows'] if r['text']=='Publishing controls');check(name+' heading size',float(h['size'].removesuffix('px'))==14*scale/100)
  r=json.loads((A/f'{name}-resources.json').read_text());contrast=min(x['contrast'] for x in r['resourceContrast']);check(name+' contrast >=4.5',contrast>=4.5)
  t=json.loads((A/f'{name}-scale-{scale}.json').read_text());check(name+' real scale probe',t['measuredPx']==16*scale/100 and t['viewport']['scale']==1 and not t['systemSettingsChanged'])
  summary.append({'palette':palette,'scale':scale,'boxes':count,'pages':13,'heading':h,'resourceContrastMin':contrast})
pre=json.loads((A/'before.json').read_text())
for f in ['interim-preservation.json','pre-palette-preservation.json','after.json']:
 d=json.loads((A/f).read_text())
 for k in ['accountIds','rows','journalHash','localStorage']:check(f+' '+k,d[k]==pre[k])
check('four final source bound sweeps',sum(x.get('evidence')=='source-binding' and x.get('source')==build and x.get('fixtureSha256')==v['artifacts']['fixtureSha'] for x in map(json.loads,(A/'phone-events.jsonl').read_text().splitlines()))==4)
for f in ['build-fixture.txt','build-ordinary.txt']:
 t=(A/f).read_text();check(f+' checks',all(x in t for x in ['17 files clean','18/18 checks passed','9568/9568 passed','BUILD SUCCESSFUL']))
(E/'android-independent-verification.json').write_text(json.dumps({'source':source,'build':build,'base':base,'checks':len(checks),'names':checks,'sweeps':summary,'peerChecks':v['checks']['passed'],'peerHashes':len(v['files']),'limit':'Captures and read-only metrics independently inspected; no remote A16 control. Isolated CSS scale, not OS setting. APK itself not locally reproduced; artifact receipt carried.'},indent=2)+'\n')
print(json.dumps({'checks':len(checks),'pages':sum(r['pages'] for r in summary),'boxes':sum(r['boxes'] for r in summary)}))
