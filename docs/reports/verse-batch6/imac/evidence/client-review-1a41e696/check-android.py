from pathlib import Path
import json,math
A=Path('/Users/josh/Projects/rora-main-b4/.b6-builds/unit-f-1a41e/docs/reports/verse-batch6/android/evidence/unit-f-candidate');out=Path(__file__).resolve().parent
checks=[]
def ck(file,kind,yes):checks.append({'file':file.name,'kind':kind,'pass':bool(yes)})
for f in A.glob('F-*.json'):
 d=json.loads(f.read_text())
 if f.name.endswith('-keyboard.json'):
  r=d['field']['rect'];ck(f,'native keyboard containment',d['cover']>100 and d['outer']==0 and d['scale']==1 and r['top']>=36 and r['bottom']<=d['visible']+2)
 if f.name.endswith('-return.json'):
  o,z=d['origin'],d['finish'];ck(f,'exact Main return',o['route']==z['route'] and abs(o['scroll']-z['scroll'])<=1 and z['outer']==0)
 if 'contrast' in f.name and isinstance(d,dict) and 'rows' in d:
  ck(f,'contrast rows',len(d['rows'])>0 and all(r['ratio']>=4.5 for r in d['rows'] if not r.get('disabled')))
 if f.name.endswith('-targets.json') and isinstance(d,dict) and 'rows' in d:
  ck(f,'44px target rows',len(d['rows'])>0 and all(r['rect']['height']>=44 and r['rect']['width']>=44 for r in d['rows']))
  utilities=[r for r in d['rows'] if (r.get('label') or '').startswith(('Refresh ','Open '))]
  if utilities:ck(f,'named icons',all(r['text']=='' for r in utilities))
res={'method':'independent recomputation from Android captured geometry; not new device operation','client':'1a41e69613a1d44c3db769445d5ff09d554f3991','checks':checks,'counts':{k:sum(x['kind']==k for x in checks) for k in set(x['kind'] for x in checks)},'failures':[x for x in checks if not x['pass']]}
(out/'android-independent.json').write_text(json.dumps(res,indent=2));print(json.dumps({'counts':res['counts'],'failures':res['failures']}));assert not res['failures']
