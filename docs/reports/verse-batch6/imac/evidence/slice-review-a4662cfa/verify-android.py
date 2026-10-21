from pathlib import Path
import hashlib,json,subprocess,math
E=Path(__file__).resolve().parent;D=E/'android/evidence/command-state-colors';r=json.loads((D/'verification.json').read_text());checks=[]
def check(n,ok):
 assert ok,n
 checks.append(n)
for x in r['files']:check(x['name']+' hash',hashlib.sha256((D/x['name']).read_bytes()).hexdigest()==x['sha256'])
for p,h in r['trees'].items():check(p+' build equality',subprocess.check_output(['git','rev-parse','a4662cfa:'+p],text=True).strip()==h)
def lum(c):
 v=[x/255 for x in c[:3]];v=[x/12.92 if x<=.04045 else ((x+.055)/1.055)**2.4 for x in v];return sum(a*b for a,b in zip(v,[.2126,.7152,.0722]))
summary=[]
for palette in ['night','daylight']:
 for scale in [100,200]:
  for kind,file in [('A16',f'{palette}-{scale}-sweep.json'),('browser',f'browser-{palette}-{scale}.json')]:
   d=json.loads((D/file).read_text());assert len(d['results'])==14
   roles=[]
   for page in d['results']:
    c=page['contrast'];check(file+'/'+page['name']+' insets and supported',not page['failures'] and not c['unsupported'] and not c['failures'])
    for t in c['rows']:
     a,b=lum(t['compositedForeground']),lum(t['compositedBackground']);ratio=(max(a,b)+.05)/(min(a,b)+.05)
     assert abs(ratio-t['ratio'])<1e-8 and ratio>=4.5,(file,page['name'],t['text'],ratio)
    roles+=c['rows']
   check(file+' all292 recomputed text ratios',len(roles)==292)
   summary.append({'palette':palette,'scale':scale,'kind':kind,'surfaces':14,'roles':len(roles),'minimum':min(t['ratio'] for t in roles)})
  setting=json.loads((D/f'{palette}-{scale}-scale-{scale}.json').read_text());check('scale'+palette+str(scale),setting['measuredPx']==16*scale/100 and setting['viewport']['scale']==1 and not setting['systemSettingsChanged'])
for p in D.glob('*.png'):
 check(p.name+' native source',r['captureProvenance'][p.name]['source']==r['source'] and r['captureProvenance'][p.name]['artifact']==r['artifacts']['fixtureSha'])
before=json.loads((D/'before.json').read_text())
for file in ['pre-fixture-preservation.json','interim-preservation.json','after.json']:
 d=json.loads((D/file).read_text());check(file+' preserved',all(d[k]==before[k] for k in ['accountIds','journalHash','rows','localStorage']))
check('ordinary restored receipt',r['artifacts']['ordinarySha']==r['artifacts']['installedSha'])
for file in ['build-fixture.txt','build-ordinary.txt']:
 t=(D/file).read_text();check(file+' mandatory checks',all(s in t for s in ['17 files clean','18/18 checks passed','9568/9568 passed','BUILD SUCCESSFUL']))
final=json.loads((D/'final-status.json').read_text());check('cleanup','launcher' in final['topActivity'] and not final['screen']['keyboardShown'] and not final['lock'] and not final['forwards'])
out={'method':'Independent hashes/source bindings and 2336 composited ratio recalculations. APK readback is Android receipt evidence, not a fresh iMac pull. Native screenshots inspected separately.','checks':len(checks),'summaries':summary,'textRolesRecomputed':sum(x['roles'] for x in summary),'nativeCaptures':len(list(D.glob('*.png'))),'hashes':len(r['files']),'failures':[]};out['method']='Independent hashes/source bindings and 2336 composited ratio recalculations. APK readback is Android receipt evidence, not a fresh iMac pull. Native screenshots inspected separately.'
(E/'android-independent-verification.json').write_text(json.dumps(out,indent=2)+'\n');print(json.dumps(out))
